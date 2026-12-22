import { NextRequest, NextResponse } from "next/server";
import {
  CRYPTO_BALANCE_ASSETS,
  FIAT_PRICE_KEYS,
} from "@/lib/account-balances";

const ALLOWED_IDS = new Set<string>(
  CRYPTO_BALANCE_ASSETS.map((asset) => asset.id),
);
const ALLOWED_VS = new Set<string>(FIAT_PRICE_KEYS);
const ALLOWED_DAYS = new Set(["7", "30", "90"]);
const CACHE_TTL_MS = 5 * 60 * 1000;

type ChartPoint = [number, number];

const cache = new Map<
  string,
  { at: number; prices: ChartPoint[]; inflight?: Promise<ChartPoint[]> }
>();

async function fetchChart(
  id: string,
  vs: string,
  days: string,
): Promise<ChartPoint[]> {
  const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=${encodeURIComponent(vs)}&days=${encodeURIComponent(days)}`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`chart_fetch_failed_${res.status}`);
  }
  const body = (await res.json()) as { prices?: ChartPoint[] };
  return (body.prices ?? []).filter(
    (point) =>
      Array.isArray(point) &&
      Number.isFinite(point[0]) &&
      Number.isFinite(point[1]),
  );
}

async function loadChart(
  key: string,
  id: string,
  vs: string,
  days: string,
): Promise<ChartPoint[]> {
  const existing = cache.get(key);
  const now = Date.now();
  if (existing && now - existing.at < CACHE_TTL_MS && existing.prices.length > 0) {
    return existing.prices;
  }
  if (existing?.inflight) return existing.inflight;

  const inflight = fetchChart(id, vs, days)
    .then((prices) => {
      cache.set(key, { at: Date.now(), prices });
      return prices;
    })
    .catch((error: unknown) => {
      const stale = cache.get(key);
      if (stale?.prices.length) return stale.prices;
      throw error;
    })
    .finally(() => {
      const current = cache.get(key);
      if (current?.inflight) {
        cache.set(key, { at: current.at, prices: current.prices });
      }
    });

  cache.set(key, {
    at: existing?.at ?? 0,
    prices: existing?.prices ?? [],
    inflight,
  });
  return inflight;
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim().toLowerCase() ?? "";
  const vs = req.nextUrl.searchParams.get("vs")?.trim().toLowerCase() ?? "";
  const days = req.nextUrl.searchParams.get("days")?.trim() ?? "";

  if (!ALLOWED_IDS.has(id) || !ALLOWED_VS.has(vs) || !ALLOWED_DAYS.has(days)) {
    return NextResponse.json({ error: "Invalid chart request." }, { status: 400 });
  }

  try {
    const prices = await loadChart(`${id}:${vs}:${days}`, id, vs, days);
    return NextResponse.json({ prices });
  } catch {
    return NextResponse.json(
      { error: "Could not load the price chart." },
      { status: 502 },
    );
  }
}
