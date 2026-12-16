"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LockKeyhole, MessageSquareReply, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/SiteHeader";
import {
  AssetId,
  CRYPTO_ASSETS,
  DemoAccountState,
  formatCryptoAmount,
  getAssetMeta,
  getDemoAccountSnapshot,
  getServerAccountSnapshot,
  saveDemoAccount,
  subscribeDemoAccount,
} from "@/lib/demo-account";

interface RegisteredClient {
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
  createdAt: string;
  details: {
    assetId: string;
    assetSymbol: string;
    amount: number | null;
    walletAddress: string;
  };
}

function formatRegisteredDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Tbilisi",
  }).format(date);
}

export default function AdminPage() {
  const account = useSyncExternalStore(
    subscribeDemoAccount,
    getDemoAccountSnapshot,
    getServerAccountSnapshot,
  );
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [adminPassword, setAdminPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [search, setSearch] = useState("");
  const [registeredClients, setRegisteredClients] = useState<
    RegisteredClient[]
  >([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientsError, setClientsError] = useState("");
  const [draft, setDraft] = useState<{
    assetId?: AssetId;
    amount?: string;
    wallet?: string;
    note?: string;
  }>({});
  const [grantAddress, setGrantAddress] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [adminNotice, setAdminNotice] = useState("");

  const assetId = draft.assetId ?? account.assetId;
  const amountInput = draft.amount ?? account.amount;
  const walletInput = draft.wallet ?? account.wallet;
  const noteInput = draft.note ?? account.note;

  const asset = getAssetMeta(account.assetId);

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
      setRegisteredClients(Array.isArray(data.clients) ? data.clients : []);
    } catch {
      setRegisteredClients([]);
      setClientsError("Network error while loading registered accounts.");
    } finally {
      setClientsLoading(false);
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
        };
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setAuthenticated(Boolean(data.authenticated));
      } catch {
        if (!cancelled) {
          setConfigured(false);
          setAuthenticated(false);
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
      return;
    }
    void loadRegisteredClients();
  }, [authenticated]);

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
      const data = (await res.json()) as { error?: string; authenticated?: boolean };
      if (!res.ok) {
        setUnlockError(data.error || "Could not unlock admin.");
        return;
      }
      setAuthenticated(Boolean(data.authenticated));
      setAdminPassword("");
    } catch {
      setUnlockError("Network error while unlocking. Please try again.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleLock() {
    try {
      await fetch("/api/admin/session", { method: "DELETE" });
    } catch {
      // Ignore network failures; local UI still locks.
    }
    setAuthenticated(false);
    setRegisteredClients([]);
  }

  function persist(next: DemoAccountState) {
    saveDemoAccount(next);
  }

  function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    const trimmedAmount = amountInput.trim();
    const parsedAmount = trimmedAmount ? Number(trimmedAmount) : 0;
    if (trimmedAmount && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      setSaveNotice("Enter an amount greater than zero, or leave it blank.");
      return;
    }
    const next: DemoAccountState = {
      ...account,
      assetId,
      amount: trimmedAmount,
      balance: parsedAmount > 0 ? parsedAmount : 0,
      wallet: walletInput.trim(),
      note: noteInput.trim(),
    };
    persist(next);
    setDraft({});
    setSaveNotice("Saved. Open the Client account tab to view the update.");
  }

  function handleClearClient() {
    const next: DemoAccountState = {
      ...account,
      amount: "",
      balance: 0,
      wallet: "",
      note: "",
    };
    persist(next);
    setDraft({});
    setSaveNotice("Removed amount, wallet, and note from the client account.");
  }

  function handleGrantWhitelist(e: React.FormEvent) {
    e.preventDefault();
    const addr = grantAddress.trim();
    if (addr.length < 16 || addr.length > 256) {
      setAdminNotice("Enter a valid wallet address (16 to 256 characters).");
      return;
    }
    const exists = account.whitelist.some(
      (a) => a.toLowerCase() === addr.toLowerCase(),
    );
    const next: DemoAccountState = {
      ...account,
      whitelist: exists ? account.whitelist : [...account.whitelist, addr],
      pending: account.pending.filter(
        (a) => a.toLowerCase() !== addr.toLowerCase(),
      ),
    };
    persist(next);
    setGrantAddress("");
    setAdminNotice("Address confirmed and whitelisted.");
  }

  function handleApprovePending(index: number) {
    const addr = account.pending[index];
    if (!addr) return;
    const exists = account.whitelist.some(
      (a) => a.toLowerCase() === addr.toLowerCase(),
    );
    const next: DemoAccountState = {
      ...account,
      whitelist: exists ? account.whitelist : [...account.whitelist, addr],
      pending: account.pending.filter((_, i) => i !== index),
    };
    persist(next);
    setAdminNotice("Address confirmed and whitelisted.");
  }

  function handleRejectPending(index: number) {
    const next: DemoAccountState = {
      ...account,
      pending: account.pending.filter((_, i) => i !== index),
    };
    persist(next);
    setAdminNotice("Address rejected.");
  }

  function handleMarkSent(id: string) {
    const next: DemoAccountState = {
      ...account,
      requests: account.requests.map((r) =>
        r.id === id && r.status === "queued" ? { ...r, status: "sent" } : r,
      ),
    };
    persist(next);
    setAdminNotice("Withdrawal marked as sent.");
  }

  function handleCancelRequest(id: string) {
    const target = account.requests.find((r) => r.id === id);
    if (!target || target.status !== "queued") return;
    const restored = Number((account.balance + target.amount).toFixed(8));
    const next: DemoAccountState = {
      ...account,
      balance: restored,
      amount: String(restored),
      requests: account.requests.map((r) =>
        r.id === id ? { ...r, status: "cancelled" } : r,
      ),
    };
    persist(next);
    setDraft((prev) => ({ ...prev, amount: undefined }));
    setAdminNotice("Withdrawal cancelled and the amount returned.");
  }

  const searchQuery = search.trim().toLowerCase();
  const haystack =
    `${account.clientName} ${account.clientEmail} ${asset.symbol} ${account.wallet}`.toLowerCase();
  const matchesSearch = haystack.includes(searchQuery);

  const filteredRegisteredClients = registeredClients.filter((client) => {
    if (!searchQuery) return true;
    const blob = [
      client.fullName,
      client.email,
      client.phone,
      client.country,
      client.details.assetSymbol,
      client.details.walletAddress,
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(searchQuery);
  });

  const summaryBits = [
    account.balance > 0
      ? `${formatCryptoAmount(account.balance)} ${asset.symbol}`
      : "",
    account.wallet ? "Wallet saved" : "",
    account.note ? "Note saved" : "",
  ].filter(Boolean);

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
              Admin unlock
            </h1>
            <p className="mt-2 text-center text-sm text-muted-foreground">
              {configured
                ? "Enter the admin password to open account controls."
                : "Set the ADMIN_PASSWORD app secret before unlocking this panel."}
            </p>
            {configured ? (
              <form className="mt-6 space-y-3" onSubmit={handleUnlock}>
                <Input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Admin password"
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
                  {unlocking ? "Unlocking…" : "Unlock admin"}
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

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 pb-20">
        <div className="mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Admin controls
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
                Account details
              </h1>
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
            Save an amount, wallet address, and note for the client, then
            confirm withdrawal addresses before funds can be withdrawn.
          </p>
        </div>

        {/* Telegram Human Support Instructions */}
        <section className="mb-6 flex items-start gap-3.5 rounded-2xl border border-border bg-white p-5 shadow-2xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
            <MessageSquareReply className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="text-sm">
            <h2 className="font-display text-base font-semibold text-[#0b1f3a]">
              Live Human Support via Telegram
            </h2>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              Every message sent from the Main Page or Client Account live chat
              is forwarded straight to your Telegram support chat. To answer a
              client live, a human support member simply{" "}
              <strong className="text-foreground">replies directly</strong> to
              the forwarded message in Telegram (or starts a message with{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs">
                #CODE
              </code>
              ) — their reply appears live in the client&apos;s chat window.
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

        <section className="mb-8 rounded-2xl border border-border bg-white p-6 shadow-2xs">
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
                    : `${filteredRegisteredClients.length} of ${registeredClients.length} shown · includes incomplete sign-ups`}
                </p>
              </div>
            </div>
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

          {clientsError ? (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {clientsError}
            </p>
          ) : null}

          {!clientsLoading && !clientsError && filteredRegisteredClients.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed bg-background/50 p-5 text-sm text-muted-foreground">
              {registeredClients.length === 0
                ? "No clients have registered on this live database yet. Create-account sign-ups (even incomplete profiles) will appear here."
                : "No registered accounts match this search."}
            </p>
          ) : null}

          {filteredRegisteredClients.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
                    <th className="border-b px-3 py-2 font-semibold">Client</th>
                    <th className="border-b px-3 py-2 font-semibold">Contact</th>
                    <th className="border-b px-3 py-2 font-semibold">Profile</th>
                    <th className="border-b px-3 py-2 font-semibold">Balance</th>
                    <th className="border-b px-3 py-2 font-semibold">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRegisteredClients.map((client) => (
                    <tr key={client.id} className="align-top">
                      <td className="border-b px-3 py-3">
                        <p className="font-medium text-[#0b1f3a]">
                          {client.fullName || "Half registration (no name yet)"}
                        </p>
                        <p className="mt-0.5 text-muted-foreground">
                          {client.email}
                        </p>
                      </td>
                      <td className="border-b px-3 py-3 text-muted-foreground">
                        <p>{client.phone || "No phone yet"}</p>
                        <p className="mt-0.5">
                          {client.country || "No country yet"}
                          {client.age !== null ? ` · Age ${client.age}` : ""}
                        </p>
                      </td>
                      <td className="border-b px-3 py-3">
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
                      </td>
                      <td className="border-b px-3 py-3 text-muted-foreground">
                        {client.details.amount && client.details.assetSymbol ? (
                          <p>
                            {formatCryptoAmount(client.details.amount)}{" "}
                            {client.details.assetSymbol}
                          </p>
                        ) : (
                          <p>No amount set</p>
                        )}
                        <p className="mt-0.5 break-all font-mono text-xs">
                          {client.details.walletAddress || "No wallet saved"}
                        </p>
                      </td>
                      <td className="border-b px-3 py-3 text-muted-foreground">
                        {formatRegisteredDate(client.createdAt)}
                        <span className="mt-0.5 block text-xs">
                          Asia/Tbilisi
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>

        {matchesSearch ? (
          <article className="rounded-2xl border border-border bg-white p-6 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#0b1f3a]">
                  {account.clientName}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {account.clientEmail}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {summaryBits.length
                    ? summaryBits.join(" · ")
                    : "Nothing shared yet"}
                </p>
              </div>
              <span className="rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700">
                Sample account
              </span>
            </div>

            <form onSubmit={handleSaveDetails} className="mt-5 grid gap-4">
              <div className="flex flex-wrap gap-3">
                <label className="grid min-w-[12rem] flex-1 gap-1.5 text-sm font-medium">
                  Coin
                  <select
                    value={assetId}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        assetId: e.target.value as AssetId,
                      }))
                    }
                    className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
                  >
                    {CRYPTO_ASSETS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.symbol})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid w-40 gap-1.5 text-sm font-medium">
                  Amount
                  <Input
                    value={amountInput}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, amount: e.target.value }))
                    }
                    inputMode="decimal"
                    placeholder="1.25"
                    className="h-10"
                  />
                </label>
              </div>

              <label className="grid gap-1.5 text-sm font-medium">
                Wallet address
                <Input
                  value={walletInput}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, wallet: e.target.value }))
                  }
                  placeholder="Address the client should see"
                  className="h-10 font-mono text-sm"
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium">
                Note for the client
                <Textarea
                  value={noteInput}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, note: e.target.value }))
                  }
                  rows={4}
                  placeholder="Case update or anything the client needs to know"
                />
              </label>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="submit"
                  className="h-10 bg-[#0b1f3a] px-5 text-white hover:bg-[#13325c]"
                >
                  Save for client
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClearClient}
                  className="h-10"
                >
                  Remove from client
                </Button>
              </div>

              {saveNotice ? (
                <p className="text-sm text-muted-foreground">{saveNotice}</p>
              ) : null}
            </form>

            {/* Withdrawal Whitelist Controls */}
            <div className="mt-6 rounded-xl border border-dashed border-border bg-background/50 p-5">
              <h3 className="font-display text-lg font-semibold text-[#0b1f3a]">
                Withdrawal whitelist
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Confirm an address only after verifying it belongs to this
                client. Until confirmed, their withdrawal is refused.
              </p>

              <form
                onSubmit={handleGrantWhitelist}
                className="mt-4 flex flex-wrap gap-2.5"
              >
                <Input
                  value={grantAddress}
                  onChange={(e) => setGrantAddress(e.target.value)}
                  placeholder="Wallet to whitelist"
                  className="h-10 min-w-64 flex-1 bg-white font-mono text-sm"
                />
                <Button
                  type="submit"
                  className="h-10 bg-[#f59a1a] font-semibold text-[#1a1205] hover:bg-[#e58e12]"
                >
                  Confirm whitelist
                </Button>
              </form>

              {account.pending.length > 0 ? (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Pending confirmation
                  </p>
                  {account.pending.map((addr, idx) => (
                    <div
                      key={addr}
                      className="flex flex-wrap items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"
                    >
                      <span className="break-all font-mono">{addr}</span>
                      <span className="rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        pending
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleApprovePending(idx)}
                        className="bg-[#0b1f3a] text-white hover:bg-[#13325c]"
                      >
                        Confirm
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRejectPending(idx)}
                      >
                        Reject
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Approved addresses
                </p>
                {account.whitelist.length > 0 ? (
                  account.whitelist.map((addr) => (
                    <div
                      key={addr}
                      className="flex flex-wrap items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"
                    >
                      <span className="break-all font-mono">{addr}</span>
                      <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        approved
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No confirmed addresses yet.
                  </p>
                )}
              </div>

              {account.requests.length > 0 ? (
                <div className="mt-4 space-y-2 border-t pt-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Withdrawal requests
                  </p>
                  {account.requests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"
                    >
                      <span>
                        <strong>
                          {formatCryptoAmount(req.amount)} {req.symbol}
                        </strong>{" "}
                        → <span className="break-all font-mono">{req.address}</span>{" "}
                        ({req.status})
                      </span>
                      {req.status === "queued" ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleMarkSent(req.id)}
                          >
                            Mark sent
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => handleCancelRequest(req.id)}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {adminNotice ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  {adminNotice}
                </p>
              ) : null}
            </div>
          </article>
        ) : (
          <p className="rounded-xl border border-dashed bg-white p-6 text-sm text-muted-foreground">
            No matching accounts found.
          </p>
        )}
      </main>
    </>
  );
}
