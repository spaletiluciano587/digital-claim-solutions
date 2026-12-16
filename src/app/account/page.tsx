"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Globe,
  Headset,
  LogOut,
  Pencil,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import {
  LiveSupportChat,
  openLiveSupportChat,
} from "@/components/LiveSupportChat";
import {
  formatCryptoAmount,
  formatUsd,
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

function formatPrice(value: number) {
  const digits = value >= 1 ? 2 : 4;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function downsample(points: PricePoint[], max = 85) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, idx) => points[Math.round(idx * step)]);
}

function CryptoChartCard({
  assetId,
  assetSymbol,
  amount,
}: {
  assetId: string;
  assetSymbol: string;
  amount: number;
}) {
  const gradId = useId().replace(/:/g, "");
  const [days, setDays] = useState<(typeof RANGES)[number]["days"]>(30);
  const [chartState, setChartState] = useState<{
    key: string;
    series: PricePoint[];
    error: boolean;
  }>({ key: "", series: [], error: false });

  const asset = getAssetMeta(assetId);
  const chartKey = `${asset.id}:${days}`;

  useEffect(() => {
    const controller = new AbortController();
    const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=usd&days=${days}`;

    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { prices?: [number, number][] };
        const pts = (body.prices ?? [])
          .filter((p) => Number.isFinite(p[1]))
          .map(([t, price]) => ({ t, price }));
        if (pts.length < 2) throw new Error("empty");
        setChartState({ key: chartKey, series: pts, error: false });
      })
      .catch((err: { name?: string }) => {
        if (err?.name === "AbortError") return;
        setChartState({ key: chartKey, series: [], error: true });
      });

    return () => controller.abort();
  }, [asset.id, days, chartKey]);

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
  const last = series[series.length - 1]?.price ?? 0;
  const change = first > 0 ? ((last - first) / first) * 100 : 0;

  const geometry = useMemo(() => {
    if (view.length < 2) return null;
    const width = 640;
    const height = 220;
    const pad = { l: 8, r: 8, t: 16, b: 12 };
    const prices = view.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || Math.abs(max) || 1;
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Recorded amount
          </p>
          <p className="mt-1 font-display text-3xl font-bold text-[#0b1f3a]">
            {formatCryptoAmount(amount)} {assetSymbol || asset.symbol}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {asset.name} market price
          </p>
        </div>

        {chartStatus === "ready" ? (
          <div className="text-left sm:text-right">
            <p className="text-xs font-medium text-muted-foreground">
              Price now
            </p>
            <p className="font-display text-2xl font-bold text-[#0b1f3a]">
              {formatPrice(last)}
            </p>
            <p className="text-sm text-muted-foreground">
              Value of this amount: {formatUsd(last * amount)}
            </p>
            <p
              className={`text-sm font-semibold ${
                change >= 0 ? "text-emerald-600" : "text-red-600"
              }`}
            >
              {change >= 0 ? "+" : ""}
              {change.toFixed(2)}% over {days} days
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex gap-2">
        {RANGES.map((r) => (
          <Button
            key={r.days}
            type="button"
            size="sm"
            variant={days === r.days ? "default" : "outline"}
            onClick={() => setDays(r.days)}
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
            The price chart could not load right now. Try switching the range in
            a moment.
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-gradient-to-b from-[#f59a1a]/10 to-transparent">
            <svg
              viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              className="h-56 w-full text-[#f59a1a]"
              role="img"
            >
              <title>
                {asset.symbol} price moved from {formatPrice(first)} to{" "}
                {formatPrice(last)} over {days} days.
              </title>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="currentColor"
                    stopOpacity="0.32"
                  />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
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

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 pb-24">
        {loading ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-2xl bg-white" />
            <div className="h-44 animate-pulse rounded-2xl bg-white" />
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
              Sign in to view your account details and case status, or register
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
            {/* Client Greeting Header */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Client account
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

            {/* Client Personal Details Card */}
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

            {/* Live Human Support Banner */}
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

            {/* Case & Account Crypto Updates (only shown when actually assigned to this account) */}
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

            {details?.amount && details.amount > 0 && details.assetId ? (
              <CryptoChartCard
                assetId={details.assetId}
                assetSymbol={details.assetSymbol}
                amount={details.amount}
              />
            ) : (
              <section className="rounded-2xl border border-dashed border-border bg-white p-6 text-sm text-muted-foreground">
                <h2 className="font-display text-base font-semibold text-[#0b1f3a]">
                  Case &amp; balance status
                </h2>
                <p className="mt-1.5 leading-relaxed">
                  No crypto amount or case wallet has been assigned to your
                  account yet. Once an investigator reviews your case and adds
                  an update, your balance chart, wallet address, and team notes
                  will appear here.
                </p>
              </section>
            )}
          </div>
        )}
      </main>

      <LiveSupportChat sourcePage="account" />
    </>
  );
}
