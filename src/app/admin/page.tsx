"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Download,
  Eye,
  FileText,
  LockKeyhole,
  MessageSquareReply,
  Save,
  Users,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/SiteHeader";
import {
  CRYPTO_BALANCE_ASSETS,
  EMPTY_BALANCES,
  FIAT_CURRENCIES,
  type FiatPriceKey,
  formatCryptoAmount,
  formatFiat,
  type AccountBalances,
  type FiatField,
} from "@/lib/account-balances";

interface RegisteredClient {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  country: string;
  age: number | null;
  profileCompleted: boolean;
  verificationStatus?: "unverified" | "pending" | "verified";
  createdAt: string;
  signupIntent?: "account" | "case";
  caseDetailsCompleted?: boolean;
  caseDetails?: {
    amountLost: string;
    approximateDates: string;
    companyNames: string;
    personNames: string;
    bankNames: string;
    cryptoExchanges: string;
  };
  balances: AccountBalances;
  hasBalances: boolean;
}

interface ClientDocumentItem {
  id: string;
  docType: "government_id" | "additional";
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

type DisplayCurrency = (typeof FIAT_CURRENCIES)[number]["code"];
type StaffRole = "admin" | "manager";

type LivePrices = Record<
  string,
  Partial<Record<FiatPriceKey, number>>
>;

function formatRegisteredDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

function balancesToDraft(balances: AccountBalances) {
  return {
    amountBtc: balances.amountBtc ? String(balances.amountBtc) : "",
    amountEth: balances.amountEth ? String(balances.amountEth) : "",
    amountUsdt: balances.amountUsdt ? String(balances.amountUsdt) : "",
    amountSol: balances.amountSol ? String(balances.amountSol) : "",
    walletAddress: balances.walletAddress,
    clientNote: balances.clientNote,
    activeBalance: balances.activeBalance,
  };
}

type DraftBalances = ReturnType<typeof balancesToDraft>;

function detectDisplayCurrency(balances: AccountBalances): DisplayCurrency {
  for (const fiat of FIAT_CURRENCIES) {
    if (balances[fiat.field] > 0) return fiat.code;
  }
  return "EUR";
}

function parseDraftAmount(value: string): number {
  const n = Number(value.trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function balanceSummary(balances: AccountBalances): string {
  const parts: string[] = [];
  for (const fiat of FIAT_CURRENCIES) {
    const value = balances[fiat.field];
    if (value > 0) parts.push(formatFiat(fiat.code, value));
  }
  for (const asset of CRYPTO_BALANCE_ASSETS) {
    const value = balances[asset.field];
    if (value > 0) parts.push(`${formatCryptoAmount(value)} ${asset.symbol}`);
  }
  if (balances.activeBalance) {
    parts.push(`Active balance ${balances.activeBalance}`);
  }
  return parts.length ? parts.join(" · ") : "No amounts set";
}

function fiatFieldForCode(code: DisplayCurrency): FiatField {
  return FIAT_CURRENCIES.find((f) => f.code === code)!.field;
}

export default function AdminPage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [configured, setConfigured] = useState(true);
  const [adminPassword, setAdminPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const canDownloadClientFiles = staffRole === "admin";

  const [search, setSearch] = useState("");
  const [registeredClients, setRegisteredClients] = useState<
    RegisteredClient[]
  >([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientsError, setClientsError] = useState("");
  const [exportingClients, setExportingClients] = useState(false);
  const [exportError, setExportError] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftBalances>(
    balancesToDraft(EMPTY_BALANCES),
  );
  const [displayCurrency, setDisplayCurrency] =
    useState<DisplayCurrency>("EUR");
  const [livePrices, setLivePrices] = useState<LivePrices>({});
  const [pricesError, setPricesError] = useState("");
  const [pricesLoading, setPricesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const [clientDocuments, setClientDocuments] = useState<ClientDocumentItem[]>(
    [],
  );
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState("");
  const [verificationStatus, setVerificationStatus] = useState<
    "unverified" | "pending" | "verified"
  >("unverified");
  const [verificationNotice, setVerificationNotice] = useState("");
  const [verificationBusy, setVerificationBusy] = useState(false);

  async function loadRegisteredClients() {
    setClientsLoading(true);
    setClientsError("");
    try {
      const res = await fetch("/api/admin/clients", { cache: "no-store" });
      const data = (await res.json()) as {
        clients?: RegisteredClient[];
        error?: string;
      };
      if (!res.ok) {
        setRegisteredClients([]);
        setClientsError(data.error || "Could not load registered accounts.");
        return;
      }
      const clients = Array.isArray(data.clients) ? data.clients : [];
      setRegisteredClients(clients);
      if (selectedId) {
        const selected = clients.find((c) => c.id === selectedId);
        if (selected) {
          setDraft(balancesToDraft(selected.balances ?? EMPTY_BALANCES));
          setDisplayCurrency(
            detectDisplayCurrency(selected.balances ?? EMPTY_BALANCES),
          );
        }
      }
    } catch {
      setRegisteredClients([]);
      setClientsError("Network error while loading registered accounts.");
    } finally {
      setClientsLoading(false);
    }
  }

  async function handleDownloadClientsExcel() {
    setExportingClients(true);
    setExportError("");
    try {
      const res = await fetch("/api/admin/clients/export", {
        cache: "no-store",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setExportError(data.error || "Could not download client Excel file.");
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/i.exec(disposition);
      const filename =
        match?.[1] ??
        `registered-clients-${new Date().toISOString().slice(0, 10)}.xlsx`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Network error while downloading Excel file.");
    } finally {
      setExportingClients(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadSession() {
      try {
        const res = await fetch("/api/admin/session", { cache: "no-store" });
        const data = (await res.json()) as {
          configured?: boolean;
          authenticated?: boolean;
          role?: StaffRole | null;
        };
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setAuthenticated(Boolean(data.authenticated));
        setStaffRole(
          data.role === "admin" || data.role === "manager" ? data.role : null,
        );
      } catch {
        if (!cancelled) {
          setConfigured(false);
          setAuthenticated(false);
          setStaffRole(null);
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    }
    void loadSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) {
      setRegisteredClients([]);
      setClientsError("");
      setSelectedId(null);
      return;
    }
    void loadRegisteredClients();
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated) return;
    let cancelled = false;

    async function loadPrices() {
      setPricesLoading(true);
      setPricesError("");
      try {
        const res = await fetch("/api/market/prices", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { prices?: LivePrices };
        if (!cancelled) setLivePrices(body.prices ?? {});
      } catch {
        if (!cancelled) {
          setPricesError(
            "Could not load live crypto prices. Try again in a moment.",
          );
        }
      } finally {
        if (!cancelled) setPricesLoading(false);
      }
    }

    void loadPrices();
    const timer = window.setInterval(() => void loadPrices(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authenticated]);

  const cryptoAmounts = useMemo(
    () => ({
      bitcoin: parseDraftAmount(draft.amountBtc),
      ethereum: parseDraftAmount(draft.amountEth),
      tether: parseDraftAmount(draft.amountUsdt),
      solana: parseDraftAmount(draft.amountSol),
    }),
    [draft.amountBtc, draft.amountEth, draft.amountUsdt, draft.amountSol],
  );

  const liveBreakdown = useMemo(() => {
    const currencyKey = displayCurrency.toLowerCase() as FiatPriceKey;

    return CRYPTO_BALANCE_ASSETS.map((asset) => {
      const amount = cryptoAmounts[asset.id as keyof typeof cryptoAmounts] ?? 0;
      const unitPrice = livePrices[asset.id]?.[currencyKey] ?? 0;
      const value = amount > 0 && unitPrice > 0 ? amount * unitPrice : 0;
      return {
        ...asset,
        amount,
        unitPrice,
        value,
      };
    });
  }, [cryptoAmounts, displayCurrency, livePrices]);

  const liveTotal = useMemo(
    () => liveBreakdown.reduce((sum, row) => sum + row.value, 0),
    [liveBreakdown],
  );

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setUnlocking(true);
    setUnlockError("");
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      });
      const data = (await res.json()) as {
        error?: string;
        authenticated?: boolean;
        role?: StaffRole | null;
      };
      if (!res.ok) {
        setUnlockError(data.error || "Could not unlock staff panel.");
        return;
      }
      setAuthenticated(Boolean(data.authenticated));
      setStaffRole(
        data.role === "admin" || data.role === "manager" ? data.role : null,
      );
      setAdminPassword("");
    } catch {
      setUnlockError("Network error while unlocking. Please try again.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleLock() {
    try {
      await fetch("/api/admin/session", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } catch {
      // Ignore network failures; local UI still locks.
    }
    setAuthenticated(false);
    setStaffRole(null);
    setRegisteredClients([]);
    setSelectedId(null);
  }

  async function loadClientDocuments(clientId: string) {
    setDocsLoading(true);
    setDocsError("");
    try {
      const res = await fetch(`/api/admin/clients/${clientId}/documents`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        documents?: ClientDocumentItem[];
        verificationStatus?: "unverified" | "pending" | "verified";
        error?: string;
      };
      if (!res.ok) {
        setClientDocuments([]);
        setDocsError(data.error || "Could not load documents.");
        return;
      }
      setClientDocuments(Array.isArray(data.documents) ? data.documents : []);
      if (data.verificationStatus) {
        setVerificationStatus(data.verificationStatus);
      }
    } catch {
      setClientDocuments([]);
      setDocsError("Network error while loading documents.");
    } finally {
      setDocsLoading(false);
    }
  }

  function handleSelectClient(client: RegisteredClient) {
    setSelectedId(client.id);
    setDraft(balancesToDraft(client.balances ?? EMPTY_BALANCES));
    setDisplayCurrency(
      detectDisplayCurrency(client.balances ?? EMPTY_BALANCES),
    );
    setVerificationStatus(client.verificationStatus ?? "unverified");
    setSaveNotice("");
    setSaveError("");
    setVerificationNotice("");
    void loadClientDocuments(client.id);
  }

  async function handleSetVerification(
    status: "verified" | "pending" | "unverified",
  ) {
    if (!selectedId) return;
    setVerificationBusy(true);
    setVerificationNotice("");
    try {
      const res = await fetch(
        `/api/admin/clients/${selectedId}/verification`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        verificationStatus?: "unverified" | "pending" | "verified";
      };
      if (!res.ok) {
        setVerificationNotice(data.error || "Could not update verification.");
        return;
      }
      if (data.verificationStatus) {
        setVerificationStatus(data.verificationStatus);
      }
      setVerificationNotice(
        status === "verified"
          ? "Client marked as verified."
          : status === "pending"
            ? "Client marked as verification pending."
            : "Client marked as not verified.",
      );
      await loadRegisteredClients();
    } catch {
      setVerificationNotice("Network error while updating verification.");
    } finally {
      setVerificationBusy(false);
    }
  }

  async function handleSaveBalances(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;

    const hasCrypto = liveBreakdown.some((row) => row.amount > 0);
    if (hasCrypto && liveTotal <= 0) {
      setSaveError(
        "Live prices are not ready yet. Wait a second and try Save again.",
      );
      return;
    }

    setSaving(true);
    setSaveNotice("");
    setSaveError("");

    const fiatPayload = {
      amountEur: 0,
      amountUsd: 0,
      amountCad: 0,
      amountGbp: 0,
      amountAud: 0,
    };
    const selectedField = fiatFieldForCode(displayCurrency);
    fiatPayload[selectedField] = Number(liveTotal.toFixed(2));

    try {
      const res = await fetch(`/api/admin/clients/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fiatPayload,
          amountBtc: draft.amountBtc,
          amountEth: draft.amountEth,
          amountUsdt: draft.amountUsdt,
          amountSol: draft.amountSol,
          walletAddress: draft.walletAddress,
          clientNote: draft.clientNote,
          activeBalance: draft.activeBalance,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        balances?: AccountBalances;
      };
      if (!res.ok) {
        setSaveError(data.error || "Could not save balances.");
        return;
      }
      if (data.balances) {
        setDraft(balancesToDraft(data.balances));
        setDisplayCurrency(detectDisplayCurrency(data.balances));
      }
      setSaveNotice(
        `Saved. Client will see crypto balances and only ${displayCurrency} fiat (${formatFiat(displayCurrency, liveTotal)}).`,
      );
      await loadRegisteredClients();
    } catch {
      setSaveError("Network error while saving balances.");
    } finally {
      setSaving(false);
    }
  }

  const searchQuery = search.trim().toLowerCase();
  const filteredRegisteredClients = registeredClients.filter((client) => {
    if (!searchQuery) return true;
    const blob = [
      client.fullName,
      client.email,
      client.phone,
      client.country,
      balanceSummary(client.balances ?? EMPTY_BALANCES),
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(searchQuery);
  });

  const selectedClient =
    registeredClients.find((client) => client.id === selectedId) ?? null;

  if (authLoading) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-16">
          <div className="h-40 animate-pulse rounded-2xl border bg-white" />
        </main>
      </>
    );
  }

  if (!authenticated) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-16">
          <section className="rounded-2xl border border-border bg-white p-7 shadow-sm">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#0b1f3a] text-[#f59a1a]">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-center font-display text-2xl font-bold text-[#0b1f3a]">
              Staff unlock
            </h1>
            <p className="mt-2 text-center text-sm text-muted-foreground">
              {configured
                ? "Enter the admin or manager password to open account controls."
                : "Set ADMIN_PASSWORD or MANAGER_PASSWORD before unlocking this panel."}
            </p>
            {configured ? (
              <form className="mt-6 space-y-3" onSubmit={handleUnlock}>
                <Input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Admin or manager password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="h-11 bg-white"
                  required
                />
                {unlockError ? (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {unlockError}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  disabled={unlocking}
                  className="h-11 w-full rounded-xl bg-[#0b1f3a] text-sm font-semibold text-white hover:bg-[#13325c]"
                >
                  {unlocking ? "Unlocking…" : "Unlock"}
                </Button>
              </form>
            ) : null}
          </section>
        </main>
      </>
    );
  }

  return (
    <>
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 pb-20">
        <div className="mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {staffRole === "manager" ? "Manager controls" : "Admin controls"}
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
                Client balances
              </h1>
              {staffRole === "manager" ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  Signed in as manager · shows clients registered in the last 12
                  hours · client file downloads are admin-only
                </p>
              ) : null}
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleLock()}
              className="h-9 rounded-lg bg-white px-3.5"
            >
              Lock admin
            </Button>
          </div>
          <p className="mt-3 rounded-xl border border-[#f59a1a]/35 bg-[#f59a1a]/10 px-4 py-2.5 text-sm text-[#7a4a00]">
            Enter crypto amounts, choose EUR/USD/CAD/GBP/AUD, and save. Live market
            prices convert crypto to the selected fiat automatically. The client
            only sees that one fiat currency plus their crypto. Use Preview
            account next to a client to open that account as the client sees it.
          </p>
        </div>

        <section className="mb-6 flex items-start gap-3.5 rounded-2xl border border-border bg-white p-5 shadow-2xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
            <MessageSquareReply className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="text-sm">
            <h2 className="font-display text-base font-semibold text-[#0b1f3a]">
              Live Human Support via Telegram
            </h2>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              Reply directly to a forwarded visitor message in Telegram (or
              start with{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                #CODE
              </code>
              ) so the answer reaches only that client.
            </p>
          </div>
        </section>

        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search accounts"
          aria-label="Search accounts"
          className="mb-5 h-11 max-w-md bg-white"
        />

        <div className="grid min-w-0 gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="min-w-0 rounded-2xl border border-border bg-white p-6 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#0b1f3a]">
                    Registered accounts
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {clientsLoading
                      ? "Loading client registrations…"
                      : staffRole === "manager"
                        ? `${filteredRegisteredClients.length} of ${registeredClients.length} from the last 12 hours · click one to edit`
                        : `${filteredRegisteredClients.length} of ${registeredClients.length} shown · click one to edit`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canDownloadClientFiles ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleDownloadClientsExcel()}
                    disabled={exportingClients || clientsLoading}
                    className="h-9 rounded-lg bg-white px-3.5"
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    {exportingClients ? "Preparing…" : "Download Excel"}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void loadRegisteredClients()}
                  disabled={clientsLoading}
                  className="h-9 rounded-lg bg-white px-3.5"
                >
                  {clientsLoading ? "Refreshing…" : "Refresh"}
                </Button>
              </div>
            </div>

            {clientsError ? (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {clientsError}
              </p>
            ) : null}
            {exportError ? (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {exportError}
              </p>
            ) : null}

            {!clientsLoading &&
            !clientsError &&
            filteredRegisteredClients.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed bg-background/50 p-5 text-sm text-muted-foreground">
                {registeredClients.length === 0
                  ? staffRole === "manager"
                    ? "No clients registered in the last 12 hours."
                    : "No clients have registered on this live database yet."
                  : "No registered accounts match this search."}
              </p>
            ) : null}

            <div className="mt-4 space-y-2">
              {filteredRegisteredClients.map((client) => {
                const selected = client.id === selectedId;
                return (
                  <div
                    key={client.id}
                    className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                      selected
                        ? "border-[#0b1f3a] bg-[#0b1f3a]/6 ring-1 ring-[#0b1f3a]/25"
                        : "border-border bg-background/40 hover:border-[#0b1f3a]/35 hover:bg-white"
                    }`}
                  >
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleSelectClient(client)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-[#0b1f3a]">
                              {client.fullName ||
                                "Half registration (no name yet)"}
                            </p>
                            <p className="mt-0.5 text-sm text-muted-foreground">
                              {client.email}
                              {client.signupIntent === "case"
                                ? " · Open case"
                                : ""}
                            </p>
                          </div>
                          <span
                            className={
                              client.profileCompleted
                                ? "rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700"
                                : "rounded-full bg-amber-500/12 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
                            }
                          >
                            {client.profileCompleted
                              ? "Full registration"
                              : "Half registration"}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">
                          {balanceSummary(client.balances ?? EMPTY_BALANCES)}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Registered {formatRegisteredDate(client.createdAt)} UTC
                        </p>
                      </button>
                      <Link
                        href={`/admin/preview/${client.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          size: "sm",
                          className: "h-8 shrink-0 rounded-lg bg-white px-3",
                        })}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Preview account
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="min-w-0 rounded-2xl border border-border bg-white p-6 shadow-2xs">
            <div className="mb-5">
              <label className="grid gap-1.5 text-sm font-medium">
                Choose client
                <select
                  value={selectedId ?? ""}
                  onChange={(e) => {
                    const next = registeredClients.find(
                      (client) => client.id === e.target.value,
                    );
                    if (next) handleSelectClient(next);
                    else {
                      setSelectedId(null);
                      setDraft(balancesToDraft(EMPTY_BALANCES));
                      setDisplayCurrency("EUR");
                    }
                  }}
                  className="h-11 w-full min-w-0 max-w-full rounded-lg border border-input bg-white px-3 text-sm"
                >
                  <option value="">Select a registered client…</option>
                  {registeredClients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {(client.fullName || "Half registration") +
                        " — " +
                        client.email}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!selectedClient ? (
              <div className="rounded-xl border border-dashed bg-background/50 p-6 text-sm text-muted-foreground">
                Choose a client, enter crypto amounts, pick a fiat currency, then
                save the live converted value.
              </div>
            ) : (
              <form onSubmit={handleSaveBalances} className="space-y-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Editing balances for
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-[#0b1f3a]">
                    {selectedClient.fullName || "Incomplete profile"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedClient.email}
                  </p>
                  <Link
                    href={`/admin/preview/${selectedClient.id}`}
                    className={buttonVariants({
                      variant: "outline",
                      className: "mt-3 h-10 rounded-lg bg-white px-3.5",
                    })}
                  >
                    <Eye className="mr-1.5 h-4 w-4" />
                    Preview account
                  </Link>
                </div>

                <div>
                  <h3 className="font-display text-base font-semibold text-[#0b1f3a]">
                    Crypto amounts
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {CRYPTO_BALANCE_ASSETS.map((asset) => (
                      <label
                        key={asset.id}
                        className="grid gap-1.5 text-sm font-medium"
                      >
                        {asset.label} ({asset.symbol})
                        <Input
                          inputMode="decimal"
                          value={draft[asset.field]}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              [asset.field]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="h-10"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-base font-semibold text-[#0b1f3a]">
                    Show fiat value as
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {FIAT_CURRENCIES.map((fiat) => (
                      <Button
                        key={fiat.code}
                        type="button"
                        size="sm"
                        variant={
                          displayCurrency === fiat.code ? "default" : "outline"
                        }
                        onClick={() => setDisplayCurrency(fiat.code)}
                        className={
                          displayCurrency === fiat.code
                            ? "bg-[#0b1f3a] text-white hover:bg-[#13325c]"
                            : ""
                        }
                      >
                        {fiat.code}
                      </Button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Only the selected currency will be visible on the client
                    account.
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-background/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Live market conversion
                      </p>
                      <p className="mt-1 font-display text-2xl font-bold text-[#0b1f3a]">
                        {formatFiat(displayCurrency, liveTotal)}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {pricesLoading
                        ? "Updating prices…"
                        : "Prices refresh about every minute"}
                    </p>
                  </div>

                  {pricesError ? (
                    <p className="mt-3 text-sm text-red-700">{pricesError}</p>
                  ) : null}

                  <div className="mt-3 space-y-2">
                    {liveBreakdown.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-sm"
                      >
                        <span className="font-medium text-[#0b1f3a]">
                          {row.amount > 0
                            ? `${formatCryptoAmount(row.amount)} ${row.symbol}`
                            : `0 ${row.symbol}`}
                        </span>
                        <span className="text-muted-foreground">
                          {row.amount > 0
                            ? row.unitPrice > 0
                              ? `${formatFiat(displayCurrency, row.value)} @ ${formatFiat(displayCurrency, row.unitPrice)}`
                              : "Waiting for live price"
                            : formatFiat(displayCurrency, 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <label className="grid gap-1.5 text-sm font-medium">
                  Wallet address
                  <Input
                    value={draft.walletAddress}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        walletAddress: e.target.value,
                      }))
                    }
                    placeholder="Optional wallet address for the client"
                    className="h-10 font-mono text-sm"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Note for the client
                  <Textarea
                    value={draft.clientNote}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        clientNote: e.target.value,
                      }))
                    }
                    rows={4}
                    placeholder="Case update visible on the client account"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Active balance
                  <Input
                    value={draft.activeBalance}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        activeBalance: e.target.value,
                      }))
                    }
                    placeholder="Optional amount, for example €2,500 or 1.25 ETH"
                    maxLength={120}
                    className="h-10"
                  />
                  <span className="text-xs font-normal text-muted-foreground">
                    Leave this empty if the client should not see Active balance.
                  </span>
                </label>

                {selectedClient.signupIntent === "case" ||
                selectedClient.caseDetailsCompleted ? (
                  <div className="rounded-xl border border-border bg-background/50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                      Submitted case details
                    </p>
                    <dl className="mt-3 grid gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Amount lost
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#0b1f3a]">
                          {selectedClient.caseDetails?.amountLost || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Approximate dates
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#0b1f3a]">
                          {selectedClient.caseDetails?.approximateDates || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Company names
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#0b1f3a]">
                          {selectedClient.caseDetails?.companyNames || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Person names
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#0b1f3a]">
                          {selectedClient.caseDetails?.personNames || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Bank names
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#0b1f3a]">
                          {selectedClient.caseDetails?.bankNames || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">
                          Crypto exchanges
                        </dt>
                        <dd className="mt-0.5 whitespace-pre-wrap font-medium text-[#0b1f3a]">
                          {selectedClient.caseDetails?.cryptoExchanges || "—"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : null}

                {saveError ? (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {saveError}
                  </p>
                ) : null}
                {saveNotice ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                    {saveNotice}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  disabled={saving || pricesLoading}
                  className="h-11 w-full rounded-xl bg-[#0b1f3a] text-sm font-semibold text-white hover:bg-[#13325c]"
                >
                  <Save className="mr-1.5 h-4 w-4" />
                  {saving
                    ? "Saving…"
                    : `Save ${formatFiat(displayCurrency, liveTotal)} + crypto`}
                </Button>

                <div className="rounded-xl border border-border bg-background/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#f59a1a]" />
                        <h3 className="font-display text-base font-semibold text-[#0b1f3a]">
                          Documents & verification
                        </h3>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Status:{" "}
                        <strong>
                          {verificationStatus === "verified"
                            ? "Verified"
                            : verificationStatus === "pending"
                              ? "Pending"
                              : "Not verified"}
                        </strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={verificationBusy}
                        onClick={() => void handleSetVerification("verified")}
                        className="bg-emerald-700 text-white hover:bg-emerald-800"
                      >
                        <BadgeCheck className="mr-1 h-3.5 w-3.5" />
                        Mark verified
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={verificationBusy}
                        onClick={() => void handleSetVerification("pending")}
                      >
                        Mark pending
                      </Button>
                    </div>
                  </div>

                  {docsError ? (
                    <p className="mt-3 text-sm text-red-700">{docsError}</p>
                  ) : null}
                  {verificationNotice ? (
                    <p className="mt-3 text-sm text-emerald-700">
                      {verificationNotice}
                    </p>
                  ) : null}

                  <div className="mt-3 space-y-2">
                    {docsLoading ? (
                      <p className="text-sm text-muted-foreground">
                        Loading documents…
                      </p>
                    ) : clientDocuments.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No documents uploaded by this client yet.
                      </p>
                    ) : (
                      clientDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-sm"
                        >
                          <div>
                            <p className="font-medium text-[#0b1f3a]">
                              {doc.fileName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {doc.docType === "government_id"
                                ? "Government ID"
                                : "Additional"}{" "}
                              · {(doc.fileSize / 1024).toFixed(1)} KB
                            </p>
                          </div>
                          {canDownloadClientFiles ? (
                            <a
                              href={`/api/admin/documents/${doc.id}`}
                              className="rounded-md border px-2.5 py-1 text-xs font-semibold text-[#0b1f3a] hover:bg-secondary"
                            >
                              Download
                            </a>
                          ) : (
                            <span className="rounded-md border border-dashed px-2.5 py-1 text-xs font-medium text-muted-foreground">
                              Admin download only
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
