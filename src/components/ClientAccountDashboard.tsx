"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  Bitcoin,
  Check,
  Copy,
  Globe,
  Headset,
  IdCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Pencil,
  Phone,
  Settings,
  User,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AccountSettingsPanel,
  type AccountSettingsSection,
} from "@/components/AccountSettingsPanel";
import { openLiveSupportChat } from "@/components/LiveSupportChat";
import {
  CRYPTO_BALANCE_ASSETS,
  FIAT_CURRENCIES,
  type FiatPriceKey,
  formatCryptoAmount,
  formatFiat,
  hasAnyBalance,
  type AccountBalances,
} from "@/lib/account-balances";

export interface ClientAccountProfile {
  id: string;
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  phone: string;
  country: string;
  age: number | null;
  profileCompleted: boolean;
  verificationStatus: "unverified" | "pending" | "verified";
  signupIntent?: "account" | "case";
  caseDetailsCompleted?: boolean;
}

interface PricePoint {
  t: number;
  price: number;
}

const RANGES = [
  { days: 7, label: "7D" },
  { days: 30, label: "30D" },
  { days: 90, label: "90D" },
] as const;

function downsample(points: PricePoint[], max = 85) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, idx) => points[Math.round(idx * step)]);
}

function buildFlatSeries(days: number, value: number): PricePoint[] {
  const now = Date.now();
  const points = Math.max(days, 7);
  return Array.from({ length: points }, (_, idx) => ({
    t: now - (points - 1 - idx) * 24 * 60 * 60 * 1000,
    price: value,
  }));
}

export function maskAccountId(id: string) {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const tail = clean.slice(-8).padStart(8, "0");
  return `DCS-EU-${tail.slice(0, 4)}-${tail.slice(4)}`;
}

function formatEur(value: number) {
  return formatFiat("EUR", value);
}

function fiatSymbol(code: string) {
  switch (code) {
    case "USD":
      return "$";
    case "CAD":
      return "C$";
    case "GBP":
      return "£";
    case "AUD":
      return "A$";
    default:
      return "€";
  }
}

function PortfolioChartCard({
  balances,
  fiatValue,
  currencyCode,
  fiatAssigned,
}: {
  balances: AccountBalances;
  fiatValue: number;
  currencyCode: string;
  fiatAssigned: boolean;
}) {
  const gradId = useId().replace(/:/g, "");
  const [days, setDays] = useState<(typeof RANGES)[number]["days"]>(30);
  const [chartState, setChartState] = useState<{
    key: string;
    series: PricePoint[];
    error: boolean;
  }>({ key: "", series: [], error: false });

  const chartKey = [
    days,
    currencyCode,
    fiatValue,
    balances.amountBtc,
    balances.amountEth,
    balances.amountUsdt,
    balances.amountSol,
  ].join(":");

  useEffect(() => {
    const controller = new AbortController();
    const cryptoHoldings = CRYPTO_BALANCE_ASSETS.map((asset) => ({
      id: asset.id,
      amount: balances[asset.field],
    })).filter((asset) => asset.amount > 0);
    const vsCurrency = currencyCode.toLowerCase() || "eur";

    async function load() {
      try {
        if (!fiatAssigned) {
          setChartState({
            key: chartKey,
            series: [],
            error: false,
          });
          return;
        }
        if (cryptoHoldings.length === 0) {
          setChartState({
            key: chartKey,
            series: buildFlatSeries(days, fiatValue),
            error: false,
          });
          return;
        }

        const seriesList = await Promise.all(
          cryptoHoldings.map(async (holding) => {
            const url = `/api/market/chart?id=${encodeURIComponent(holding.id)}&vs=${encodeURIComponent(vsCurrency)}&days=${days}`;
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) throw new Error(String(res.status));
            const body = (await res.json()) as { prices?: [number, number][] };
            return (body.prices ?? [])
              .filter((p) => Number.isFinite(p[1]))
              .map(([t, price]) => ({ t, price: price * holding.amount }));
          }),
        );

        if (seriesList.some((s) => s.length < 2)) {
          throw new Error("empty");
        }

        const base = seriesList.reduce((shortest, current) =>
          current.length < shortest.length ? current : shortest,
        );
        const combined = base.map((point, idx) => {
          const cryptoTotal = seriesList.reduce((sum, series) => {
            const ratio = idx / Math.max(base.length - 1, 1);
            const sourceIdx = Math.round(ratio * (series.length - 1));
            return sum + (series[sourceIdx]?.price ?? 0);
          }, 0);
          return { t: point.t, price: cryptoTotal };
        });

        setChartState({ key: chartKey, series: combined, error: false });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setChartState({ key: chartKey, series: [], error: true });
      }
    }

    void load();
    return () => controller.abort();
  }, [
    balances.amountBtc,
    balances.amountEth,
    balances.amountUsdt,
    balances.amountSol,
    chartKey,
    currencyCode,
    days,
    fiatAssigned,
    fiatValue,
  ]);

  const chartStatus: "loading" | "ready" | "error" =
    chartState.key !== chartKey
      ? "loading"
      : chartState.error
        ? "error"
        : "ready";

  const series = useMemo(
    () => (chartState.key === chartKey ? chartState.series : []),
    [chartState, chartKey],
  );
  const view = useMemo(() => downsample(series), [series]);
  const first = series[0]?.price ?? 0;
  const last = fiatValue;
  const change = first > 0 ? ((last - first) / first) * 100 : 0;

  const geometry = useMemo(() => {
    if (view.length < 2) return null;
    const width = 640;
    const height = 220;
    const pad = { l: 8, r: 8, t: 18, b: 14 };
    const prices = view.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || 1;
    const coords = view.map((pt, i) => {
      const x = pad.l + (i / (view.length - 1)) * (width - pad.l - pad.r);
      const y =
        pad.t + (1 - (pt.price - min) / span) * (height - pad.t - pad.b);
      return [x, y] as const;
    });
    const line = coords
      .map(
        ([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`,
      )
      .join(" ");
    const area = `${line} L${coords[coords.length - 1][0].toFixed(2)},${height - pad.b} L${coords[0][0].toFixed(2)},${height - pad.b} Z`;
    return { width, height, line, area, end: coords[coords.length - 1] };
  }, [view]);

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[linear-gradient(160deg,#071324_0%,#0b1f3a_55%,#102848_100%)] text-white shadow-[0_20px_50px_rgba(7,19,36,0.45)]">
      <div className="border-b border-white/10 px-6 py-5 sm:px-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/55">
              {fiatAssigned
                ? `Portfolio value (${currencyCode})`
                : "Portfolio value"}
            </p>
            <p className="mt-1 font-display text-3xl font-bold tracking-tight">
              {fiatAssigned ? formatFiat(currencyCode, last) : "Not assigned"}
            </p>
            <p className="mt-1 text-sm text-white/65">
              {fiatAssigned
                ? "Fiat balance for the selected range"
                : "A fiat balance will appear here after it is assigned"}
            </p>
          </div>
          {chartStatus === "ready" && last > 0 ? (
            <div className="rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-left sm:text-right">
              <p className="text-xs font-medium text-white/55">
                Change over {days} days
              </p>
              <p
                className={`mt-1 font-display text-2xl font-bold ${
                  change >= 0 ? "text-emerald-300" : "text-red-300"
                }`}
              >
                {change >= 0 ? "+" : ""}
                {change.toFixed(2)}%
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-white/12 bg-white/6 px-4 py-3 text-sm text-white/75">
              Chart updates when balances are assigned
            </div>
          )}
        </div>
      </div>

      <div className="px-6 py-5 sm:px-7">
        {fiatAssigned ? (
        <div className="flex gap-2">
          {RANGES.map((r) => (
            <Button
              key={r.days}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDays(r.days)}
              className={
                days === r.days
                  ? "border-[#f59a1a]/50 bg-[#f59a1a] text-[#1a1205] hover:bg-[#e58e12]"
                  : "border-white/15 bg-white/5 text-white hover:bg-white/10"
              }
            >
              {r.label}
            </Button>
          ))}
        </div>
        ) : null}

        <div className="mt-4">
          {!fiatAssigned ? (
            <p className="rounded-xl border border-dashed border-white/20 px-4 py-10 text-center text-sm text-white/60">
              The portfolio chart will appear after a fiat balance is assigned.
            </p>
          ) : chartStatus === "loading" ? (
            <div className="h-56 animate-pulse rounded-xl bg-white/8" />
          ) : chartStatus === "error" || !geometry ? (
            <p className="rounded-xl border border-dashed border-white/20 px-4 py-10 text-center text-sm text-white/60">
              The portfolio chart could not load right now. Try another range in
              a moment.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[linear-gradient(180deg,rgba(245,154,26,0.18),rgba(7,19,36,0.2)_68%)]">
              <svg
                viewBox={`0 0 ${geometry.width} ${geometry.height}`}
                className="h-56 w-full text-[#f59a1a]"
                role="img"
              >
                <title>
                  Portfolio value moved from {formatFiat(currencyCode, first)} to{" "}
                  {formatFiat(currencyCode, last)} over {days} days.
                </title>
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="currentColor"
                      stopOpacity="0.42"
                    />
                    <stop
                      offset="100%"
                      stopColor="currentColor"
                      stopOpacity="0"
                    />
                  </linearGradient>
                </defs>
                <path d={geometry.area} fill={`url(#${gradId})`} />
                <path
                  d={geometry.line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <circle
                  cx={geometry.end[0]}
                  cy={geometry.end[1]}
                  r="4.5"
                  fill="currentColor"
                />
              </svg>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ClientAccountDashboard({
  client,
  balances,
  onClientUpdated,
  onSignOut,
  signingOut = false,
  preview,
}: {
  client: ClientAccountProfile;
  balances: AccountBalances;
  onClientUpdated: (next: Partial<ClientAccountProfile>) => void;
  onSignOut?: () => void;
  signingOut?: boolean;
  preview?: {
    canDownloadDocuments: boolean;
  };
}) {
  const [livePrices, setLivePrices] = useState<
    Record<string, Partial<Record<FiatPriceKey, number>>>
  >({});
  const [pricesUpdatedAt, setPricesUpdatedAt] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [section, setSection] = useState<
    "overview" | AccountSettingsSection | "details"
  >("overview");
  const isPreview = Boolean(preview);

  useEffect(() => {
    let cancelled = false;

    async function loadLivePrices() {
      try {
        const res = await fetch("/api/market/prices", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as {
          prices?: Record<
            string,
            Partial<Record<FiatPriceKey, number>>
          >;
          updatedAt?: string;
        };
        if (cancelled) return;
        if (body.prices) setLivePrices(body.prices);
        if (body.updatedAt) setPricesUpdatedAt(body.updatedAt);
      } catch {
        // Keep last known prices if refresh fails.
      }
    }

    void loadLivePrices();
    const timer = window.setInterval(() => void loadLivePrices(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [client.id]);

  async function handleCopyWallet() {
    if (!balances.walletAddress.trim()) return;
    try {
      await navigator.clipboard.writeText(balances.walletAddress.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const visibleCrypto = CRYPTO_BALANCE_ASSETS.filter(
    (asset) => balances[asset.field] > 0,
  );
  const primaryFiat =
    FIAT_CURRENCIES.find((fiat) => balances[fiat.field] > 0) ?? null;
  const showFiatPanel = Boolean(primaryFiat);
  const showCryptoPanel = visibleCrypto.length > 0;

  const liveFiatValue = useMemo(() => {
    if (!primaryFiat || visibleCrypto.length === 0) {
      return primaryFiat ? balances[primaryFiat.field] : 0;
    }
    const currencyKey = primaryFiat.code.toLowerCase() as FiatPriceKey;
    const total = visibleCrypto.reduce((sum, asset) => {
      const amount = balances[asset.field];
      const unit = livePrices[asset.id]?.[currencyKey] ?? 0;
      return sum + (amount > 0 && unit > 0 ? amount * unit : 0);
    }, 0);
    return total > 0 ? total : balances[primaryFiat.field];
  }, [balances, livePrices, primaryFiat, visibleCrypto]);

  const pricesLabel = pricesUpdatedAt
    ? `Live · updated ${new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "UTC",
      }).format(new Date(pricesUpdatedAt))}`
    : "Live market value";

  const navItems = [
    { id: "overview" as const, label: "Account overview", icon: LayoutDashboard },
    { id: "settings" as const, label: "Account settings", icon: Settings },
    { id: "profile" as const, label: "Edit personal information", icon: Pencil },
    { id: "password" as const, label: "Change password", icon: KeyRound },
    { id: "details" as const, label: "Account details", icon: User },
    { id: "verification" as const, label: "Verification", icon: IdCard },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="h-fit rounded-2xl border border-white/10 bg-[#081628]/85 p-3 text-white shadow-[0_18px_40px_rgba(0,0,0,0.28)] backdrop-blur-sm lg:sticky lg:top-24">
        <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
          Client menu
        </p>
        <nav className="grid gap-1" aria-label="Client account">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? "bg-[#f59a1a] text-[#1a1205]"
                    : "text-white/80 hover:bg-white/8 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={isPreview ? undefined : openLiveSupportChat}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-white/80 transition hover:bg-white/8 hover:text-white"
          >
            <Headset className="h-4 w-4 shrink-0" aria-hidden="true" />
            Support chat
          </button>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => onSignOut?.()}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-white/80 transition hover:bg-white/8 hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {signingOut ? "Logging out…" : "Log out"}
          </button>
        </nav>
      </aside>

      <div className="min-w-0 space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f59a1a]/90">
          Client banking overview
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Welcome, {client.fullName || client.email}
        </h1>
      </div>

      {section === "overview" ? (
      <>

      <section className="overflow-hidden rounded-2xl border border-white/12 bg-[radial-gradient(circle_at_top_right,rgba(245,154,26,0.28),transparent_42%),linear-gradient(135deg,#06101f,#0b1f3a_48%,#153563)] p-6 text-white shadow-[0_20px_50px_rgba(0,0,0,0.35)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/60">
              {primaryFiat
                ? `Live ${primaryFiat.code} value`
                : visibleCrypto.length > 0
                  ? "Crypto balance"
                  : "Available balance"}
            </p>
            <p className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
              {primaryFiat
                ? formatFiat(primaryFiat.code, liveFiatValue)
                : visibleCrypto.length === 1
                  ? `${formatCryptoAmount(balances[visibleCrypto[0].field])} ${visibleCrypto[0].symbol}`
                  : visibleCrypto.length > 1
                    ? `${visibleCrypto.length} holdings`
                    : formatEur(0)}
            </p>
            <p className="mt-2 text-sm text-white/70">
              {visibleCrypto.length > 0
                ? `${pricesLabel} from your crypto holdings`
                : hasAnyBalance(balances)
                  ? "Balances assigned to your case account"
                  : "Balances start at zero until funds are assigned"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-black/20 px-4 py-3 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">
              Account number
            </p>
            <p className="mt-1 font-mono text-sm tracking-wide text-white">
              {maskAccountId(client.id)}
            </p>
            <p className="mt-2 text-xs text-white/60">
              {primaryFiat
                ? `Display currency: ${primaryFiat.code}`
                : "No fiat assigned yet"}
            </p>
          </div>
        </div>
      </section>

      {showFiatPanel || showCryptoPanel ? (
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#081628]/85 text-white shadow-[0_18px_40px_rgba(0,0,0,0.3)] backdrop-blur-sm">
          <div className="border-b border-white/10 px-6 py-4 sm:px-7">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">
              Account holdings
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold text-white">
              Balances overview
            </h2>
          </div>

          <div
            className={
              showFiatPanel && showCryptoPanel
                ? "grid md:grid-cols-2"
                : "grid"
            }
          >
            {showFiatPanel && primaryFiat ? (
              <article
                className={`flex flex-col justify-between bg-[linear-gradient(180deg,rgba(245,154,26,0.08),transparent_70%)] px-6 py-6 sm:px-7 ${
                  showCryptoPanel
                    ? "border-b border-white/10 md:border-r md:border-b-0"
                    : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#f59a1a]/15 text-sm font-bold text-[#f59a1a]">
                    <span aria-hidden="true">{fiatSymbol(primaryFiat.code)}</span>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/50">
                      Fiat balance
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {primaryFiat.label}
                    </h3>
                  </div>
                </div>
                <div className="mt-7">
                  <p className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    {formatFiat(primaryFiat.code, liveFiatValue)}
                  </p>
                  <p className="mt-2 text-sm text-white/55">
                    {visibleCrypto.length > 0
                      ? "Live market value of your crypto holdings"
                      : "Assigned fiat balance"}
                  </p>
                </div>
              </article>
            ) : null}

            {showCryptoPanel ? (
              <article className="flex flex-col justify-between bg-[linear-gradient(180deg,rgba(56,130,246,0.1),transparent_70%)] px-6 py-6 sm:px-7">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-[#f59a1a]">
                    {visibleCrypto[0]?.symbol === "BTC" ? (
                      <Bitcoin className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Wallet className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/50">
                      Crypto balance
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {visibleCrypto.length === 1
                        ? visibleCrypto[0].label
                        : "Digital assets"}
                    </h3>
                  </div>
                </div>
                <div className="mt-7 space-y-3">
                  {visibleCrypto.map((asset) => (
                    <div
                      key={asset.id}
                      className="flex items-end justify-between gap-4 rounded-xl border border-white/8 bg-black/20 px-3.5 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-white">
                          {asset.label}
                        </p>
                        <p className="text-xs text-white/50">{asset.symbol}</p>
                      </div>
                      <p className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                        {formatCryptoAmount(balances[asset.field])}{" "}
                        <span className="text-lg font-semibold text-white/55">
                          {asset.symbol}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            ) : null}
          </div>
        </section>
      ) : null}

      <PortfolioChartCard
        balances={balances}
        fiatValue={liveFiatValue}
        currencyCode={primaryFiat?.code ?? "EUR"}
        fiatAssigned={Boolean(primaryFiat)}
      />

      {balances.clientNote ? (
        <section className="rounded-2xl border border-white/10 bg-[#081628]/85 p-6 text-white shadow-[0_18px_40px_rgba(0,0,0,0.28)]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">
            Note from the team
          </p>
          <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-white/90">
            {balances.clientNote}
          </p>
        </section>
      ) : null}

      {balances.activeBalance ? (
        <section className="rounded-2xl border border-white/10 bg-[#081628]/85 p-6 text-white shadow-[0_18px_40px_rgba(0,0,0,0.28)]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">
            Active balance
          </p>
          <p className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
            {balances.activeBalance}
          </p>
        </section>
      ) : null}

      {balances.walletAddress ? (
        <section className="rounded-2xl border border-white/10 bg-[#081628]/85 p-6 text-white shadow-[0_18px_40px_rgba(0,0,0,0.28)]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">
            Wallet address
          </p>
          <p className="mt-3 break-all font-mono text-sm text-white/90">
            {balances.walletAddress}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCopyWallet()}
            className="mt-4 border-white/20 bg-white/8 text-white hover:bg-white/12"
          >
            {copied ? (
              <>
                <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-300" />
                Copied
              </>
            ) : (
              <>
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                Copy address
              </>
            )}
          </Button>
        </section>
      ) : null}
      </>
      ) : null}

      {section === "settings" ||
      section === "profile" ||
      section === "password" ||
      section === "verification" ? (
      <AccountSettingsPanel
        section={section}
        client={{
          email: client.email,
          firstName: client.firstName,
          middleName: client.middleName,
          lastName: client.lastName,
          phone: client.phone,
          country: client.country,
          age: client.age,
          verificationStatus: client.verificationStatus ?? "unverified",
        }}
        preview={
          preview
            ? {
                clientId: client.id,
                canDownloadDocuments: preview.canDownloadDocuments,
              }
            : undefined
        }
        onClientUpdated={(next) => {
          const patch: Partial<ClientAccountProfile> = {};
          if (next.firstName !== undefined) patch.firstName = next.firstName;
          if (next.middleName !== undefined) patch.middleName = next.middleName;
          if (next.lastName !== undefined) patch.lastName = next.lastName;
          if (next.phone !== undefined) patch.phone = next.phone;
          if (next.country !== undefined) patch.country = next.country;
          if (next.age !== undefined) patch.age = next.age;
          if (next.verificationStatus !== undefined) {
            patch.verificationStatus = next.verificationStatus;
          }
          onClientUpdated(patch);
        }}
      />
      ) : null}

      {section === "details" ? (
      <section className="rounded-2xl border border-white/10 bg-[#081628]/85 p-6 text-white shadow-[0_18px_40px_rgba(0,0,0,0.28)] backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          <User className="h-4 w-4 text-[#f59a1a]" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">
            Your account details
          </h2>
        </div>

        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-white/8 bg-white/5 p-3.5">
            <dt className="text-xs font-medium text-white/50">Full name</dt>
            <dd className="mt-1 font-semibold text-white">{client.fullName}</dd>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/5 p-3.5">
            <dt className="text-xs font-medium text-white/50">Email</dt>
            <dd className="mt-1 break-all font-medium text-white">
              {client.email}
            </dd>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/5 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-white/50">
              <Phone className="h-3.5 w-3.5" />
              Phone number
            </dt>
            <dd className="mt-1 font-medium text-white">
              {client.phone || "Not provided"}
            </dd>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/5 p-3.5">
            <dt className="flex items-center gap-1.5 text-xs font-medium text-white/50">
              <Globe className="h-3.5 w-3.5" />
              Country
            </dt>
            <dd className="mt-1 font-medium text-white">{client.country}</dd>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/5 p-3.5">
            <dt className="text-xs font-medium text-white/50">Age</dt>
            <dd className="mt-1 font-medium text-white">{client.age ?? "—"}</dd>
          </div>
        </dl>
      </section>
      ) : null}
      </div>
    </div>
  );
}
