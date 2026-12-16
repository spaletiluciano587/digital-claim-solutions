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
import {
  CRYPTO_ASSETS,
  formatCryptoAmount,
  getAssetMeta,
} from "@/lib/demo-account";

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
}

interface AccountDetails {
  assetId: string;
  assetSymbol: string;
  amount: number | null;
  walletAddress: string;
  clientNote: string;
}

interface MeResponse {
  authenticated: boolean;
  client: ClientProfile | null;
  details: AccountDetails | null;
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

function formatEur(value: number) {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatMarketPrice(value: number) {
  const digits = value >= 1 ? 2 : 4;
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function downsample(points: PricePoint[], max = 85) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, idx) => points[Math.round(idx * step)]);
}

function buildZeroSeries(days: number): PricePoint[] {
  const now = Date.now();
  const points = Math.max(days, 7);
  return Array.from({ length: points }, (_, idx) => ({
    t: now - (points - 1 - idx) * 24 * 60 * 60 * 1000,
    price: 0,
  }));
}

function maskAccountId(id: string) {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const tail = clean.slice(-8).padStart(8, "0");
  return `DCS-EU-${tail.slice(0, 4)}-${tail.slice(4)}`;
}

function PortfolioChartCard({
  assetId,
  amount,
  fiatEur,
}: {
  assetId: string;
  amount: number;
  fiatEur: number;
}) {
  const gradId = useId().replace(/:/g, "");
  const [days, setDays] = useState<(typeof RANGES)[number]["days"]>(30);
  const [chartState, setChartState] = useState<{
    key: string;
    series: PricePoint[];
    error: boolean;
  }>({ key: "", series: [], error: false });

  const asset = getAssetMeta(assetId || "bitcoin");
  const hasCrypto = amount > 0;
  const chartKey = `${asset.id}:${days}:${hasCrypto ? amount : 0}`;

  useEffect(() => {
    if (!hasCrypto) {
      setChartState({
        key: chartKey,
        series: buildZeroSeries(days),
        error: false,
      });
      return;
    }

    const controller = new AbortController();
    const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=eur&days=${days}`;

    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { prices?: [number, number][] };
        const pts = (body.prices ?? [])
          .filter((p) => Number.isFinite(p[1]))
          .map(([t, price]) => ({ t, price: price * amount }));
        if (pts.length < 2) throw new Error("empty");
        setChartState({ key: chartKey, series: pts, error: false });
      })
      .catch((err: { name?: string }) => {
        if (err?.name === "AbortError") return;
        setChartState({ key: chartKey, series: [], error: true });
      });

    return () => controller.abort();
  }, [asset.id, days, chartKey, hasCrypto, amount]);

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
  const last = series[series.length - 1]?.price ?? fiatEur;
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
              Portfolio value
            </p>
            <p className="mt-1 font-display text-3xl font-bold tracking-tight">
              {formatEur(hasCrypto ? last : fiatEur)}
            </p>
            <p className="mt-1 text-sm text-white/70">
              {hasCrypto
                ? `${formatCryptoAmount(amount)} ${asset.symbol} marked to EUR`
                : "Balances start at zero until case funds are assigned"}
            </p>
          </div>
          {chartStatus === "ready" && hasCrypto ? (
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
              Live market chart ready for assigned assets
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
            <div className="overflow-hidden rounded-xl border border-border bg-[linear-gradient(180deg,rgba(245,154,26,0.12),transparent_68%),linear-gradient(90deg,rgba(11,31,58,0.04)_1px,transparent_1px),linear-gradient(rgba(11,31,58,0.04)_1px,transparent_1px)] bg-size-[100%_100%,40px_40px,40px_40px]">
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

function MarketGlanceChart() {
  const gradId = useId().replace(/:/g, "");
  const [chartState, setChartState] = useState<{
    series: PricePoint[];
    error: boolean;
    loaded: boolean;
  }>({ series: [], error: false, loaded: false });

  useEffect(() => {
    const controller = new AbortController();
    fetch(
      "https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=eur&days=30",
      { signal: controller.signal },
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { prices?: [number, number][] };
        const pts = (body.prices ?? [])
          .filter((p) => Number.isFinite(p[1]))
          .map(([t, price]) => ({ t, price }));
        if (pts.length < 2) throw new Error("empty");
        setChartState({ series: pts, error: false, loaded: true });
      })
      .catch((err: { name?: string }) => {
        if (err?.name === "AbortError") return;
        setChartState({ series: [], error: true, loaded: true });
      });
    return () => controller.abort();
  }, []);

  const view = useMemo(
    () => downsample(chartState.series),
    [chartState.series],
  );
  const first = chartState.series[0]?.price ?? 0;
  const last = chartState.series[chartState.series.length - 1]?.price ?? 0;
  const change = first > 0 ? ((last - first) / first) * 100 : 0;

  const geometry = useMemo(() => {
    if (view.length < 2) return null;
    const width = 640;
    const height = 180;
    const pad = { l: 8, r: 8, t: 14, b: 12 };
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
    <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Market overview
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-[#0b1f3a]">
            Bitcoin / EUR · 30 days
          </h2>
        </div>
        {chartState.loaded && !chartState.error ? (
          <div className="text-left sm:text-right">
            <p className="font-display text-2xl font-bold text-[#0b1f3a]">
              {formatMarketPrice(last)}
            </p>
            <p
              className={`text-sm font-semibold ${
                change >= 0 ? "text-emerald-600" : "text-red-600"
              }`}
            >
              {change >= 0 ? "+" : ""}
              {change.toFixed(2)}%
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        {!chartState.loaded ? (
          <div className="h-44 animate-pulse rounded-xl bg-muted" />
        ) : chartState.error || !geometry ? (
          <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            Market chart unavailable right now.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-gradient-to-b from-[#0b1f3a]/8 to-transparent">
            <svg
              viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              className="h-44 w-full text-[#0b1f3a]"
              role="img"
            >
              <title>
                Bitcoin moved from {formatMarketPrice(first)} to{" "}
                {formatMarketPrice(last)} over 30 days.
              </title>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="currentColor"
                    stopOpacity="0.28"
                  />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={geometry.area} fill={`url(#${gradId})`} />
              <path
                d={geometry.line}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.75"
                strokeLinejoin="round"
              />
              <circle
                cx={geometry.end[0]}
                cy={geometry.end[1]}
                r="4"
                fill="#f59a1a"
              />
            </svg>
          </div>
        )}
      </div>
    </section>
  );
}

export default function AccountPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [details, setDetails] = useState<AccountDetails | null>(null);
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
        setDetails(data.details);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSignOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => undefined);
    setClient(null);
    setDetails(null);
    setSigningOut(false);
    router.refresh();
  }

  async function handleCopyWallet() {
    if (!details?.walletAddress.trim()) return;
    try {
      await navigator.clipboard.writeText(details.walletAddress.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const fiatEur = 0;
  const assignedAmount =
    details?.amount && details.amount > 0 ? details.amount : 0;
  const assignedAssetId = details?.assetId || "";

  const cryptoBalances = CRYPTO_ASSETS.map((asset) => {
    const amount =
      assignedAssetId === asset.id && assignedAmount > 0 ? assignedAmount : 0;
    return {
      id: asset.id,
      symbol: asset.symbol,
      name: asset.name,
      amount,
    };
  });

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
                    Available balance
                  </p>
                  <p className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
                    {formatEur(fiatEur)}
                  </p>
                  <p className="mt-2 text-sm text-white/75">
                    EUR settlement account · ready for recovered funds
                  </p>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/8 px-4 py-3 backdrop-blur-sm">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                    Account number
                  </p>
                  <p className="mt-1 font-mono text-sm tracking-wide text-white">
                    {maskAccountId(client.id)}
                  </p>
                  <p className="mt-2 text-xs text-white/65">Currency: EUR</p>
                </div>
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <article className="rounded-2xl border border-border bg-white p-5 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
                    <Euro className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Fiat
                    </p>
                    <h2 className="font-display text-base font-semibold text-[#0b1f3a]">
                      Euro
                    </h2>
                  </div>
                </div>
                <p className="mt-4 font-display text-2xl font-bold text-[#0b1f3a]">
                  {formatEur(fiatEur)}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Cash balance
                </p>
              </article>

              {cryptoBalances.map((asset) => (
                <article
                  key={asset.id}
                  className="rounded-2xl border border-border bg-white p-5 shadow-2xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#0b1f3a]/08 text-[#0b1f3a]">
                      {asset.symbol === "BTC" ? (
                        <Bitcoin className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Wallet className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                        Crypto
                      </p>
                      <h2 className="font-display text-base font-semibold text-[#0b1f3a]">
                        {asset.name}
                      </h2>
                    </div>
                  </div>
                  <p className="mt-4 font-display text-2xl font-bold text-[#0b1f3a]">
                    {formatCryptoAmount(asset.amount)} {asset.symbol}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {asset.amount > 0
                      ? "Assigned to your case"
                      : "Zero balance"}
                  </p>
                </article>
              ))}
            </section>

            <PortfolioChartCard
              assetId={assignedAssetId || "bitcoin"}
              amount={assignedAmount}
              fiatEur={fiatEur}
            />

            <MarketGlanceChart />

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

            {details?.clientNote ? (
              <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Note from the team
                </p>
                <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-foreground">
                  {details.clientNote}
                </p>
              </section>
            ) : null}

            {details?.walletAddress ? (
              <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Wallet address
                </p>
                <p className="mt-3 break-all font-mono text-sm text-foreground">
                  {details.walletAddress}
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
