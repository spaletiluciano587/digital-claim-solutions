"use client";

import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { Check, Copy, Headset, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteHeader } from "@/components/SiteHeader";
import {
  LiveSupportChat,
  openLiveSupportChat,
} from "@/components/LiveSupportChat";
import {
  DemoAccountState,
  formatCryptoAmount,
  formatUsd,
  getAssetMeta,
  getDemoAccountSnapshot,
  getServerAccountSnapshot,
  saveDemoAccount,
  subscribeDemoAccount,
} from "@/lib/demo-account";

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

export default function AccountPage() {
  const gradId = useId().replace(/:/g, "");
  const account = useSyncExternalStore(
    subscribeDemoAccount,
    getDemoAccountSnapshot,
    getServerAccountSnapshot,
  );
  const [days, setDays] = useState<(typeof RANGES)[number]["days"]>(30);
  const [chartState, setChartState] = useState<{
    key: string;
    series: PricePoint[];
    error: boolean;
  }>({ key: "", series: [], error: false });
  const [copied, setCopied] = useState(false);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawAddress, setWithdrawAddress] = useState("");
  const [toast, setToast] = useState<{ message: string; ok: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const asset = getAssetMeta(account.assetId);
  const chartKey = `${asset.id}:${days}`;

  useEffect(() => {
    if (account.balance <= 0) return;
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
  }, [asset.id, days, account.balance, chartKey]);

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
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
      .join(" ");
    const area = `${line} L${coords[coords.length - 1][0].toFixed(2)},${height - pad.b} L${coords[0][0].toFixed(2)},${height - pad.b} Z`;
    return { width, height, line, area, end: coords[coords.length - 1] };
  }, [view]);

  async function handleCopyWallet() {
    if (!account.wallet.trim()) return;
    try {
      await navigator.clipboard.writeText(account.wallet.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handleWithdrawSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(withdrawAmount);
    const addr = withdrawAddress.trim();

    if (!withdrawAmount.trim() || !Number.isFinite(val) || val <= 0) {
      setToast({ ok: false, message: "Enter an amount greater than zero." });
      return;
    }
    if (val > account.balance) {
      setToast({
        ok: false,
        message: "That amount is higher than the balance on your account.",
      });
      return;
    }
    if (addr.length < 16 || addr.length > 256) {
      setToast({ ok: false, message: "Enter the wallet address." });
      return;
    }

    const approvedSet = new Set(account.whitelist.map((a) => a.toLowerCase()));
    if (!approvedSet.has(addr.toLowerCase())) {
      const pendingLower = new Set(account.pending.map((a) => a.toLowerCase()));
      if (!pendingLower.has(addr.toLowerCase())) {
        const next: DemoAccountState = {
          ...account,
          pending: [...account.pending, addr],
        };
        saveDemoAccount(next);
      }
      setToast({
        ok: false,
        message: "Withdrawal wallet address is not whitelisted.",
      });
      return;
    }

    const remaining = Number((account.balance - val).toFixed(8));
    const nextRequest = {
      id: `${Date.now()}`,
      amount: val,
      symbol: asset.symbol,
      address: addr,
      status: "queued" as const,
      createdAt: new Date().toISOString(),
    };
    const next: DemoAccountState = {
      ...account,
      balance: Math.max(0, remaining),
      amount: remaining > 0 ? String(remaining) : "",
      requests: [nextRequest, ...account.requests],
    };
    saveDemoAccount(next);
    setWithdrawAmount("");
    setWithdrawAddress("");
    setWithdrawOpen(false);
    setToast({
      ok: true,
      message:
        "Withdrawal accepted. It is queued for transfer to your whitelisted address.",
    });
  }

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 pb-24">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Signed-in client · {account.clientName}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
            Your account
          </h1>
          <p className="mt-3 rounded-xl border border-[#f59a1a]/35 bg-[#f59a1a]/10 px-4 py-2.5 text-sm text-[#7a4a00]">
            Sample client account synced with the Admin tab in this browser.
            Live chat below connects directly to your human support team on
            Telegram.
          </p>
        </div>

        <div className="space-y-5">
          {/* Live Human Support Banner inside Client Account */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#0b1f3a]/15 bg-gradient-to-r from-[#0b1f3a] to-[#153563] p-5 text-white shadow-sm">
            <div className="flex items-start gap-3.5">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/12 text-[#f59a1a]">
                <Headset className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold">
                  Need help with your case or wallet whitelist?
                </h2>
                <p className="mt-0.5 text-sm text-white/80">
                  Message a live human support member directly — replies come
                  straight from our support team on Telegram.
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

          {/* Team Note */}
          {account.note.trim() ? (
            <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Note from the team
              </p>
              <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-foreground">
                {account.note}
              </p>
            </section>
          ) : null}

          {/* Wallet Address */}
          {account.wallet.trim() ? (
            <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Wallet address
              </p>
              <p className="mt-3 break-all font-mono text-sm text-foreground">
                {account.wallet}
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

          {/* Crypto Price Chart */}
          {account.balance > 0 ? (
            <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Recorded amount
                  </p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#0b1f3a]">
                    {formatCryptoAmount(account.balance)} {asset.symbol}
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
                      Value of this amount: {formatUsd(last * account.balance)}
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
                    The price chart could not load right now. Try switching the
                    range in a moment.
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
              <p className="mt-2.5 text-xs text-muted-foreground">
                Public market price via CoinGecko. Shows the recorded account
                amount at current market rates.
              </p>
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-border bg-white p-6 text-sm text-muted-foreground">
              No recorded crypto balance is currently set on this account.
            </section>
          )}

          {/* Withdrawal Section */}
          <section className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0b1f3a]">
                  Withdraw
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Available: {formatCryptoAmount(account.balance)}{" "}
                  {asset.symbol}. Funds can only move to a wallet an admin has
                  confirmed for you.
                </p>
              </div>
              {account.balance > 0 ? (
                <Button
                  type="button"
                  onClick={() => setWithdrawOpen((prev) => !prev)}
                  className="bg-[#0b1f3a] text-white hover:bg-[#13325c]"
                >
                  {withdrawOpen ? "Close" : "Withdraw"}
                </Button>
              ) : null}
            </div>

            {account.whitelist.length > 0 ? (
              <ul className="mt-4 space-y-1.5 text-sm">
                {account.whitelist.map((addr) => (
                  <li key={addr} className="break-all font-mono text-foreground">
                    Whitelisted: {addr}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                No wallet is whitelisted on this account yet.
              </p>
            )}

            {withdrawOpen && account.balance > 0 ? (
              <form
                onSubmit={handleWithdrawSubmit}
                className="mt-5 grid gap-3.5 rounded-xl border border-border bg-background/60 p-4"
              >
                <label className="grid gap-1.5 text-sm font-medium">
                  Amount ({asset.symbol})
                  <Input
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    inputMode="decimal"
                    placeholder={`Up to ${formatCryptoAmount(account.balance)}`}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Wallet address
                  <Input
                    value={withdrawAddress}
                    onChange={(e) => setWithdrawAddress(e.target.value)}
                    placeholder="Address you control"
                    className="font-mono text-sm"
                  />
                </label>
                <Button
                  type="submit"
                  className="h-10 bg-[#f59a1a] font-semibold text-[#1a1205] hover:bg-[#e58e12]"
                >
                  Submit withdrawal
                </Button>
              </form>
            ) : null}

            {account.requests.length > 0 ? (
              <div className="mt-5 border-t pt-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Withdrawal requests
                </p>
                <ul className="mt-2.5 space-y-2 text-sm text-muted-foreground">
                  {account.requests.map((req) => (
                    <li key={req.id}>
                      <span className="font-semibold text-foreground">
                        {formatCryptoAmount(req.amount)} {req.symbol}
                      </span>{" "}
                      to <span className="break-all font-mono">{req.address}</span>{" "}
                      — <span className="capitalize">{req.status}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>
      </main>

      {toast ? (
        <div
          role="status"
          aria-live="assertive"
          className={`fixed bottom-20 left-4 z-50 flex max-w-sm items-start gap-2.5 rounded-xl border bg-white px-4 py-3 text-sm shadow-xl sm:bottom-6 sm:left-6 ${
            toast.ok ? "border-emerald-500" : "border-red-500"
          }`}
        >
          {!toast.ok ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          ) : null}
          <span>{toast.message}</span>
        </div>
      ) : null}

      <LiveSupportChat
        sourcePage="account"
        defaultName={account.clientName}
        defaultEmail={account.clientEmail}
      />
    </>
  );
}
