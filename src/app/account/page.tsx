"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import {
  Bitcoin,
  Check,
  Copy,
  Euro,
  Globe,
  Headset,
  LogOut,
  Pencil,
  Phone,
  ShieldCheck,
  User,
  Wallet,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import {
  LiveSupportChat,
  openLiveSupportChat,
} from "@/components/LiveSupportChat";
import { AccountSettingsPanel } from "@/components/AccountSettingsPanel";
import {
  CRYPTO_BALANCE_ASSETS,
  EMPTY_BALANCES,
  FIAT_CURRENCIES,
  formatCryptoAmount,
  formatFiat,
  hasAnyBalance,
  type AccountBalances,
} from "@/lib/account-balances";

interface ClientProfile {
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
}

interface MeResponse {
  authenticated: boolean;
  client: ClientProfile | null;
  balances: AccountBalances | null;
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

const FALLBACK_FX_TO_EUR: Record<string, number> = {
  EUR: 1,
  USD: 0.92,
  CAD: 0.67,
  GBP: 1.17,
};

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

function maskAccountId(id: string) {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const tail = clean.slice(-8).padStart(8, "0");
  return `DCS-EU-${tail.slice(0, 4)}-${tail.slice(4)}`;
}

function formatEur(value: number) {
  return formatFiat("EUR", value);
}

function PortfolioChartCard({
  balances,
  fxToEur,
}: {
  balances: AccountBalances;
  fxToEur: Record<string, number>;
}) {
  const gradId = useId().replace(/:/g, "");
  const [days, setDays] = useState<(typeof RANGES)[number]["days"]>(30);
  const [chartState, setChartState] = useState<{
    key: string;
    series: PricePoint[];
    error: boolean;
  }>({ key: "", series: [], error: false });

  const fiatEurNow =
    balances.amountEur * (fxToEur.EUR ?? 1) +
    balances.amountUsd * (fxToEur.USD ?? FALLBACK_FX_TO_EUR.USD) +
    balances.amountCad * (fxToEur.CAD ?? FALLBACK_FX_TO_EUR.CAD) +
    balances.amountGbp * (fxToEur.GBP ?? FALLBACK_FX_TO_EUR.GBP);

  const chartKey = [
    days,
    fiatEurNow,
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

    async function load() {
      try {
        if (cryptoHoldings.length === 0) {
          setChartState({
            key: chartKey,
            series: buildFlatSeries(days, fiatEurNow),
            error: false,
          });
          return;
        }

        const seriesList = await Promise.all(
          cryptoHoldings.map(async (holding) => {
            const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(holding.id)}/market_chart?vs_currency=eur&days=${days}`;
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
          return { t: point.t, price: cryptoTotal + fiatEurNow };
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
    days,
    fiatEurNow,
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
  const last = series[series.length - 1]?.price ?? fiatEurNow;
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
    <section className="overflow-hidden rounded-2xl border border-border bg-white shadow-2xs">
      <div className="border-b border-border/70 bg-gradient-to-r from-[#071324] via-[#0b1f3a] to-[#12315a] px-6 py-5 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/65">
              Portfolio value (EUR)
            </p>
            <p className="mt-1 font-display text-3xl font-bold tracking-tight">
              {formatEur(last)}
            </p>
            <p className="mt-1 text-sm text-white/70">
              Fiat + crypto marked to euro for the selected range
            </p>
          </div>
          {chartStatus === "ready" && last > 0 ? (
            <div className="text-left sm:text-right">
              <p className="text-xs font-medium text-white/65">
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
            <div className="rounded-xl border border-white/15 bg-white/8 px-4 py-3 text-sm text-white/80">
              Chart updates when balances are assigned
            </div>
          )}
        </div>
      </div>

      <div className="px-6 py-5">
        <div className="flex gap-2">
          {RANGES.map((r) => (
            <Button
              key={r.days}
              type="button"
              size="sm"
              variant={days === r.days ? "default" : "outline"}
              onClick={() => setDays(r.days)}
              className={
                days === r.days
                  ? "bg-[#0b1f3a] text-white hover:bg-[#13325c]"
                  : ""
              }
            >
              {r.label}
            </Button>
          ))}
        </div>

        <div className="mt-4">
          {chartStatus === "loading" ? (
            <div className="h-56 animate-pulse rounded-xl bg-muted" />
          ) : chartStatus === "error" || !geometry ? (
            <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              The portfolio chart could not load right now. Try another range in
              a moment.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-[linear-gradient(180deg,rgba(245,154,26,0.12),transparent_68%)]">
              <svg
                viewBox={`0 0 ${geometry.width} ${geometry.height}`}
                className="h-56 w-full text-[#f59a1a]"
                role="img"
              >
                <title>
                  Portfolio value moved from {formatEur(first)} to{" "}
                  {formatEur(last)} over {days} days.
                </title>
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="currentColor"
                      stopOpacity="0.34"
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

export default function AccountPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [balances, setBalances] = useState<AccountBalances>(EMPTY_BALANCES);
  const [fxToEur, setFxToEur] = useState<Record<string, number>>(FALLBACK_FX_TO_EUR);
  const [livePrices, setLivePrices] = useState<
    Record<string, Partial<Record<"eur" | "usd" | "cad" | "gbp", number>>>
  >({});
  const [pricesUpdatedAt, setPricesUpdatedAt] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/me", { cache: "no-store" })
      .then((res) => res.json() as Promise<MeResponse>)
      .then((data) => {
        if (cancelled) return;
        if (data.authenticated && data.client && !data.client.profileCompleted) {
          router.replace("/onboarding");
          return;
        }
        setClient(data.client);
        setBalances(data.balances ?? EMPTY_BALANCES);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("https://api.frankfurter.app/latest?from=EUR&to=USD,CAD,GBP", {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as {
          rates?: Record<string, number>;
        };
        const rates = body.rates ?? {};
        setFxToEur({
          EUR: 1,
          USD: rates.USD ? 1 / rates.USD : FALLBACK_FX_TO_EUR.USD,
          CAD: rates.CAD ? 1 / rates.CAD : FALLBACK_FX_TO_EUR.CAD,
          GBP: rates.GBP ? 1 / rates.GBP : FALLBACK_FX_TO_EUR.GBP,
        });
      })
      .catch(() => {
        setFxToEur(FALLBACK_FX_TO_EUR);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;

    async function loadLivePrices() {
      try {
        const res = await fetch("/api/market/prices", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as {
          prices?: Record<
            string,
            Partial<Record<"eur" | "usd" | "cad" | "gbp", number>>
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
    // Market APIs rate-limit hard; poll often and refresh cached live prices server-side.
    const timer = window.setInterval(() => void loadLivePrices(), 2_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [client]);

  async function handleSignOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => undefined);
    setClient(null);
    setBalances(EMPTY_BALANCES);
    setSigningOut(false);
    router.refresh();
  }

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
    FIAT_CURRENCIES.find((fiat) => balances[fiat.field] > 0) ??
    (visibleCrypto.length > 0 ? FIAT_CURRENCIES[0] : null);

  const liveFiatValue = useMemo(() => {
    if (!primaryFiat || visibleCrypto.length === 0) {
      return primaryFiat ? balances[primaryFiat.field] : 0;
    }
    const currencyKey = primaryFiat.code.toLowerCase() as
      | "eur"
      | "usd"
      | "cad"
      | "gbp";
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
        timeZone: "Asia/Tbilisi",
      }).format(new Date(pricesUpdatedAt))}`
    : "Live market value";

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 pb-24">
        {loading ? (
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-2xl bg-white" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="h-28 animate-pulse rounded-2xl bg-white" />
              <div className="h-28 animate-pulse rounded-2xl bg-white" />
              <div className="h-28 animate-pulse rounded-2xl bg-white" />
            </div>
            <div className="h-64 animate-pulse rounded-2xl bg-white" />
          </div>
        ) : !client ? (
          <section className="mx-auto max-w-xl rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#0b1f3a] text-[#f59a1a]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold text-[#0b1f3a]">
              Client account portal
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Sign in to view your account balances and case status, or register
              in two quick steps to create your client account.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                href="/register"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "h-11 rounded-xl bg-[#f59a1a] px-6 text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]",
                })}
              >
                Create account
              </Link>
              <Link
                href="/login"
                className={buttonVariants({
                  size: "lg",
                  variant: "outline",
                  className: "h-11 rounded-xl px-6 text-sm font-semibold",
                })}
              >
                Client sign in
              </Link>
            </div>
          </section>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Client banking overview
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
                  Welcome, {client.fullName || client.email}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/onboarding"
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                    className: "h-9 rounded-lg bg-white px-3.5",
                  })}
                >
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  Edit details
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="h-9 rounded-lg bg-white px-3.5"
                >
                  <LogOut className="mr-1.5 h-3.5 w-3.5" />
                  {signingOut ? "Signing out..." : "Sign out"}
                </Button>
              </div>
            </div>

            <section className="overflow-hidden rounded-2xl border border-[#0b1f3a]/20 bg-[radial-gradient(circle_at_top_right,rgba(245,154,26,0.22),transparent_42%),linear-gradient(135deg,#071324,#0b1f3a_48%,#12315a)] p-6 text-white shadow-sm sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/65">
                    {primaryFiat
                      ? `Live ${primaryFiat.code} value`
                      : "Available balance"}
                  </p>
                  <p className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                    {primaryFiat
                      ? formatFiat(primaryFiat.code, liveFiatValue)
                      : formatEur(0)}
                  </p>
                  <p className="mt-2 text-sm text-white/75">
                    {visibleCrypto.length > 0
                      ? `${pricesLabel} from your crypto holdings`
                      : hasAnyBalance(balances)
                        ? "Balances assigned to your case account"
                        : "Balances start at zero until funds are assigned"}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/8 px-4 py-3 backdrop-blur-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                    Account number
                  </p>
                  <p className="mt-1 font-mono text-sm tracking-wide text-white">
                    {maskAccountId(client.id)}
                  </p>
                  <p className="mt-2 text-xs text-white/65">
                    {primaryFiat
                      ? `Display currency: ${primaryFiat.code}`
                      : "No fiat assigned yet"}
                  </p>
                </div>
              </div>
            </section>

            {primaryFiat || visibleCrypto.length > 0 ? (
              <section className="overflow-hidden rounded-2xl border border-border bg-white shadow-2xs">
                <div className="border-b border-border/70 px-6 py-4 sm:px-8">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Account holdings
                  </p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#0b1f3a]">
                    Balances overview
                  </h2>
                </div>

                <div className="grid md:grid-cols-2">
                  <article className="flex flex-col justify-between border-b border-border/70 px-6 py-7 sm:px-8 md:border-r md:border-b-0">
                    <div className="flex items-center gap-3">
                      <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
                        <Euro className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Fiat balance
                        </p>
                        <h3 className="font-display text-lg font-semibold text-[#0b1f3a]">
                          {primaryFiat ? primaryFiat.label : "Fiat"}
                        </h3>
                      </div>
                    </div>
                    <div className="mt-8">
                      <p className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
                        {primaryFiat
                          ? formatFiat(primaryFiat.code, liveFiatValue)
                          : formatEur(0)}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {visibleCrypto.length > 0
                          ? "Live market value of your crypto holdings"
                          : "Assigned fiat balance"}
                      </p>
                    </div>
                  </article>

                  <article className="flex flex-col justify-between px-6 py-7 sm:px-8">
                    <div className="flex items-center gap-3">
                      <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#0b1f3a]/08 text-[#0b1f3a]">
                        {visibleCrypto[0]?.symbol === "BTC" ? (
                          <Bitcoin className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <Wallet className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                          Crypto balance
                        </p>
                        <h3 className="font-display text-lg font-semibold text-[#0b1f3a]">
                          {visibleCrypto.length === 1
                            ? visibleCrypto[0].label
                            : "Digital assets"}
                        </h3>
                      </div>
                    </div>
                    <div className="mt-8 space-y-4">
                      {visibleCrypto.length > 0 ? (
                        visibleCrypto.map((asset) => (
                          <div
                            key={asset.id}
                            className="flex items-end justify-between gap-4 border-b border-border/60 pb-3 last:border-b-0 last:pb-0"
                          >
                            <div>
                              <p className="text-sm font-medium text-[#0b1f3a]">
                                {asset.label}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {asset.symbol}
                              </p>
                            </div>
                            <p className="font-display text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
                              {formatCryptoAmount(balances[asset.field])}{" "}
                              <span className="text-lg font-semibold text-muted-foreground">
                                {asset.symbol}
                              </span>
                            </p>
                          </div>
                        ))
                      ) : (
                        <p className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
                          0
                        </p>
                      )}
                    </div>
                  </article>
                </div>
              </section>
            ) : null}

            <PortfolioChartCard balances={balances} fxToEur={fxToEur} />

            <AccountSettingsPanel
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
              onClientUpdated={(next) => {
                setClient((prev) => {
                  if (!prev) return prev;
                  const firstName = next.firstName ?? prev.firstName;
                  const middleName = next.middleName ?? prev.middleName;
                  const lastName = next.lastName ?? prev.lastName;
                  const fullName = [firstName, middleName, lastName]
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .join(" ");
                  return {
                    ...prev,
                    ...next,
                    firstName,
                    middleName,
                    lastName,
                    fullName,
                  };
                });
              }}
            />

            <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <User className="h-4 w-4 text-[#f59a1a]" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-[#0b1f3a]">
                  Your account details
                </h2>
              </div>

              <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-xl bg-background/70 p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Full name
                  </dt>
                  <dd className="mt-1 font-semibold text-foreground">
                    {client.fullName}
                  </dd>
                </div>
                <div className="rounded-xl bg-background/70 p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Email
                  </dt>
                  <dd className="mt-1 break-all font-medium text-foreground">
                    {client.email}
                  </dd>
                </div>
                <div className="rounded-xl bg-background/70 p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    Phone number
                  </dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {client.phone || "Not provided"}
                  </dd>
                </div>
                <div className="rounded-xl bg-background/70 p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Globe className="h-3.5 w-3.5" />
                    Country
                  </dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {client.country}
                  </dd>
                </div>
                <div className="rounded-xl bg-background/70 p-3.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Age
                  </dt>
                  <dd className="mt-1 font-medium text-foreground">
                    {client.age ?? "—"}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#0b1f3a]/15 bg-gradient-to-r from-[#0b1f3a] to-[#153563] p-5 text-white shadow-sm">
              <div className="flex items-start gap-3.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/12 text-[#f59a1a]">
                  <Headset className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    Need help with your case?
                  </h2>
                  <p className="mt-0.5 text-sm text-white/80">
                    Chat directly with a live human support member — replies
                    come straight from our team.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={openLiveSupportChat}
                className="h-10 rounded-xl bg-[#f59a1a] px-4 text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]"
              >
                Chat with human support
              </Button>
            </section>

            {balances.clientNote ? (
              <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Note from the team
                </p>
                <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-foreground">
                  {balances.clientNote}
                </p>
              </section>
            ) : null}

            {balances.walletAddress ? (
              <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Wallet address
                </p>
                <p className="mt-3 break-all font-mono text-sm text-foreground">
                  {balances.walletAddress}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyWallet()}
                  className="mt-4"
                >
                  {copied ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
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
          </div>
        )}
      </main>

      <LiveSupportChat sourcePage="account" />
    </>
  );
}
