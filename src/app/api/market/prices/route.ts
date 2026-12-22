import { NextResponse } from "next/server";
import {
  CRYPTO_BALANCE_ASSETS,
  FIAT_PRICE_KEYS,
  type FiatPriceKey,
} from "@/lib/account-balances";

type VsCurrency = FiatPriceKey;

type PriceMap = Record<string, Partial<Record<VsCurrency, number>>>;

const CACHE_TTL_MS = 8_000;
const cache: {
  at: number;
  prices: PriceMap;
} = {
  at: 0,
  prices: {},
};

async function fetchLivePrices(): Promise<PriceMap> {
  const ids = CRYPTO_BALANCE_ASSETS.map((asset) => asset.id).join(",");
  const res = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=${FIAT_PRICE_KEYS.join(",")}`,
    {
      cache: "no-store",
      headers: { Accept: "application/json" },
    },
  );
  if (!res.ok) {
    throw new Error(`price_fetch_failed_${res.status}`);
  }
  return (await res.json()) as PriceMap;
}

export async function GET() {
  const now = Date.now();
  if (now - cache.at < CACHE_TTL_MS && Object.keys(cache.prices).length > 0) {
    return NextResponse.json({
      prices: cache.prices,
      updatedAt: new Date(cache.at).toISOString(),
      cached: true,
    });
  }

  try {
    const prices = await fetchLivePrices();
    cache.prices = prices;
    cache.at = now;
    return NextResponse.json({
      prices,
      updatedAt: new Date(now).toISOString(),
      cached: false,
    });
  } catch {
    if (Object.keys(cache.prices).length > 0) {
      return NextResponse.json({
        prices: cache.prices,
        updatedAt: new Date(cache.at).toISOString(),
        cached: true,
        stale: true,
      });
    }
    return NextResponse.json(
      { error: "Could not load live market prices." },
      { status: 502 },
    );
  }
}
