export const CRYPTO_ASSETS = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "tether", symbol: "USDT", name: "Tether" },
  { id: "solana", symbol: "SOL", name: "Solana" },
] as const;

export type AssetId = (typeof CRYPTO_ASSETS)[number]["id"];

export interface WithdrawalRequest {
  id: string;
  amount: number;
  symbol: string;
  address: string;
  status: "queued" | "sent" | "cancelled";
  createdAt: string;
}

export interface DemoAccountState {
  clientName: string;
  clientEmail: string;
  assetId: AssetId;
  amount: string;
  balance: number;
  wallet: string;
  note: string;
  whitelist: string[];
  pending: string[];
  requests: WithdrawalRequest[];
}

export const DEFAULT_ACCOUNT_STATE: DemoAccountState = {
  clientName: "Alex Client",
  clientEmail: "alex.client@example.com",
  assetId: "bitcoin",
  amount: "1.25",
  balance: 1.25,
  wallet: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
  note: "We traced the funds to an exchange cold wallet. Keep this case open and use only a wallet address you control when you request a withdrawal. An admin must confirm that address first.",
  whitelist: [],
  pending: [],
  requests: [],
};

const STORAGE_KEY = "dcs_demo_account_v2";
const CHANGE_EVENT = "dcs:demo-account-changed";

let cachedRaw: string | null = null;
let cachedState: DemoAccountState = DEFAULT_ACCOUNT_STATE;

export function getAssetMeta(assetId: string) {
  return (
    CRYPTO_ASSETS.find((item) => item.id === assetId) ?? CRYPTO_ASSETS[0]
  );
}

export function getServerAccountSnapshot(): DemoAccountState {
  return DEFAULT_ACCOUNT_STATE;
}

export function getDemoAccountSnapshot(): DemoAccountState {
  if (typeof window === "undefined") return DEFAULT_ACCOUNT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_ACCOUNT_STATE;
    }
    if (raw === cachedRaw) {
      return cachedState;
    }
    const parsed = JSON.parse(raw) as Partial<DemoAccountState>;
    const validAsset = CRYPTO_ASSETS.some((a) => a.id === parsed.assetId)
      ? (parsed.assetId as AssetId)
      : DEFAULT_ACCOUNT_STATE.assetId;
    cachedRaw = raw;
    cachedState = {
      clientName:
        typeof parsed.clientName === "string"
          ? parsed.clientName
          : DEFAULT_ACCOUNT_STATE.clientName,
      clientEmail:
        typeof parsed.clientEmail === "string"
          ? parsed.clientEmail
          : DEFAULT_ACCOUNT_STATE.clientEmail,
      assetId: validAsset,
      amount: typeof parsed.amount === "string" ? parsed.amount : "",
      balance:
        typeof parsed.balance === "number" && Number.isFinite(parsed.balance)
          ? Math.max(0, parsed.balance)
          : 0,
      wallet: typeof parsed.wallet === "string" ? parsed.wallet : "",
      note: typeof parsed.note === "string" ? parsed.note : "",
      whitelist: Array.isArray(parsed.whitelist)
        ? parsed.whitelist.filter((v): v is string => typeof v === "string")
        : [],
      pending: Array.isArray(parsed.pending)
        ? parsed.pending.filter((v): v is string => typeof v === "string")
        : [],
      requests: Array.isArray(parsed.requests)
        ? parsed.requests.filter(
            (r): r is WithdrawalRequest =>
              Boolean(r) &&
              typeof r.amount === "number" &&
              typeof r.address === "string",
          )
        : [],
    };
    return cachedState;
  } catch {
    return DEFAULT_ACCOUNT_STATE;
  }
}

export function subscribeDemoAccount(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CHANGE_EVENT, handler);
  };
}

export function saveDemoAccount(next: DemoAccountState): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(next);
  cachedRaw = serialized;
  cachedState = next;
  window.localStorage.setItem(STORAGE_KEY, serialized);
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function formatCryptoAmount(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 8,
  }).format(value);
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}
