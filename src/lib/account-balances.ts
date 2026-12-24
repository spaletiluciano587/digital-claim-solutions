export const FIAT_CURRENCIES = [
  { code: "EUR", label: "Euro", field: "amountEur" },
  { code: "USD", label: "US Dollar", field: "amountUsd" },
  { code: "CAD", label: "Canadian Dollar", field: "amountCad" },
  { code: "GBP", label: "British Pound", field: "amountGbp" },
  { code: "AUD", label: "Australian Dollar", field: "amountAud" },
] as const;

export type FiatPriceKey = "eur" | "usd" | "cad" | "gbp" | "aud";

export const FIAT_PRICE_KEYS = ["eur", "usd", "cad", "gbp", "aud"] as const;

export const CRYPTO_BALANCE_ASSETS = [
  { id: "bitcoin", symbol: "BTC", label: "Bitcoin", field: "amountBtc" },
  { id: "ethereum", symbol: "ETH", label: "Ethereum", field: "amountEth" },
  { id: "tether", symbol: "USDT", label: "Tether", field: "amountUsdt" },
  { id: "solana", symbol: "SOL", label: "Solana", field: "amountSol" },
] as const;

export type FiatField = (typeof FIAT_CURRENCIES)[number]["field"];
export type CryptoField = (typeof CRYPTO_BALANCE_ASSETS)[number]["field"];

export interface AccountBalances {
  amountEur: number;
  amountUsd: number;
  amountCad: number;
  amountGbp: number;
  amountAud: number;
  amountBtc: number;
  amountEth: number;
  amountUsdt: number;
  amountSol: number;
  walletAddress: string;
  clientNote: string;
  activeBalance: string;
}

export const EMPTY_BALANCES: AccountBalances = {
  amountEur: 0,
  amountUsd: 0,
  amountCad: 0,
  amountGbp: 0,
  amountAud: 0,
  amountBtc: 0,
  amountEth: 0,
  amountUsdt: 0,
  amountSol: 0,
  walletAddress: "",
  clientNote: "",
  activeBalance: "",
};

export interface AccountDetailsRow {
  amount_eur?: string | number | null;
  amount_usd?: string | number | null;
  amount_cad?: string | number | null;
  amount_gbp?: string | number | null;
  amount_aud?: string | number | null;
  amount_btc?: string | number | null;
  amount_eth?: string | number | null;
  amount_usdt?: string | number | null;
  amount_sol?: string | number | null;
  asset_id?: string | null;
  asset_symbol?: string | null;
  amount?: string | number | null;
  wallet_address?: string | null;
  client_note?: string | null;
  active_balance?: string | null;
}

function toAmount(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function mapDetailsRow(row?: AccountDetailsRow | null): AccountBalances {
  if (!row) return { ...EMPTY_BALANCES };

  const balances: AccountBalances = {
    amountEur: toAmount(row.amount_eur),
    amountUsd: toAmount(row.amount_usd),
    amountCad: toAmount(row.amount_cad),
    amountGbp: toAmount(row.amount_gbp),
    amountAud: toAmount(row.amount_aud),
    amountBtc: toAmount(row.amount_btc),
    amountEth: toAmount(row.amount_eth),
    amountUsdt: toAmount(row.amount_usdt),
    amountSol: toAmount(row.amount_sol),
    walletAddress: row.wallet_address?.trim() ?? "",
    clientNote: row.client_note?.trim() ?? "",
    activeBalance: row.active_balance?.trim() ?? "",
  };

  // Backward compatibility with older single-crypto amount rows.
  const legacyAmount = toAmount(row.amount);
  if (legacyAmount > 0) {
    const assetId = (row.asset_id ?? "").toLowerCase();
    if (assetId === "bitcoin" && balances.amountBtc <= 0) {
      balances.amountBtc = legacyAmount;
    } else if (assetId === "ethereum" && balances.amountEth <= 0) {
      balances.amountEth = legacyAmount;
    } else if (assetId === "tether" && balances.amountUsdt <= 0) {
      balances.amountUsdt = legacyAmount;
    } else if (assetId === "solana" && balances.amountSol <= 0) {
      balances.amountSol = legacyAmount;
    } else if (!assetId && balances.amountBtc <= 0) {
      balances.amountBtc = legacyAmount;
    }
  }

  return balances;
}

export function parseNonNegativeNumber(
  value: unknown,
  label: string,
  max = 1_000_000_000,
): { ok: true; value: number } | { ok: false; error: string } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: 0 };
  }
  if (typeof value !== "string" && typeof value !== "number") {
    return { ok: false, error: `Invalid ${label}.` };
  }
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n < 0) {
    return { ok: false, error: `${label} must be zero or greater.` };
  }
  if (n > max) {
    return { ok: false, error: `${label} is too large.` };
  }
  return { ok: true, value: n };
}

export function formatFiat(code: string, value: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCryptoAmount(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 8,
  }).format(value);
}

export function hasAnyBalance(balances: AccountBalances): boolean {
  return (
    balances.amountEur > 0 ||
    balances.amountUsd > 0 ||
    balances.amountCad > 0 ||
    balances.amountGbp > 0 ||
    balances.amountAud > 0 ||
    balances.amountBtc > 0 ||
    balances.amountEth > 0 ||
    balances.amountUsdt > 0 ||
    balances.amountSol > 0
  );
}

export function primaryCryptoForLegacy(balances: AccountBalances): {
  assetId: string;
  assetSymbol: string;
  amount: number;
} {
  for (const asset of CRYPTO_BALANCE_ASSETS) {
    const amount = balances[asset.field];
    if (amount > 0) {
      return { assetId: asset.id, assetSymbol: asset.symbol, amount };
    }
  }
  return { assetId: "", assetSymbol: "", amount: 0 };
}
