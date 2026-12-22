"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { LiveSupportChat } from "@/components/LiveSupportChat";
import {
  ClientAccountDashboard,
  type ClientAccountProfile,
} from "@/components/ClientAccountDashboard";
import {
  EMPTY_BALANCES,
  type AccountBalances,
} from "@/lib/account-balances";

type StaffRole = "admin" | "manager";

export default function AdminClientPreviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const clientId = typeof params.id === "string" ? params.id : "";

  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [client, setClient] = useState<ClientAccountProfile | null>(null);
  const [balances, setBalances] = useState<AccountBalances>(EMPTY_BALANCES);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const sessionRes = await fetch("/api/admin/session", {
          cache: "no-store",
        });
        const session = (await sessionRes.json()) as {
          authenticated?: boolean;
          role?: StaffRole | null;
        };
        if (cancelled) return;
        if (!session.authenticated) {
          setAuthenticated(false);
          setStaffRole(null);
          setClient(null);
          setLoading(false);
          return;
        }
        setAuthenticated(true);
        setStaffRole(
          session.role === "admin" || session.role === "manager"
            ? session.role
            : null,
        );

        if (!clientId) {
          setError("Client not found.");
          setClient(null);
          setLoading(false);
          return;
        }

        const res = await fetch(`/api/admin/clients/${clientId}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          client?: ClientAccountProfile;
          balances?: AccountBalances;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.client) {
          setClient(null);
          setError(data.error || "Could not open this client account.");
          setLoading(false);
          return;
        }
        setClient(data.client);
        setBalances(data.balances ?? EMPTY_BALANCES);
      } catch {
        if (!cancelled) {
          setError("Network error while loading the client preview.");
          setClient(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const showAccount = Boolean(authenticated && client && !error);

  return (
    <>
      <SiteHeader previewAsClient={showAccount} homeOnly={showAccount} />

      <main className="relative min-h-[calc(100vh-4.5rem)] flex-1 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_85%_-10%,rgba(245,154,26,0.18),transparent_55%),radial-gradient(ellipse_55%_45%_at_5%_30%,rgba(56,130,246,0.14),transparent_60%),linear-gradient(165deg,#050d18_0%,#0a1a31_42%,#0d2344_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(180,210,245,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(180,210,245,0.5) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage:
              "linear-gradient(to bottom, rgba(0,0,0,0.55), transparent 85%)",
          }}
        />

        <div className="relative mx-auto w-full max-w-6xl px-4 py-8 pb-24">
          {loading ? (
            <div className="space-y-4">
              <div className="h-40 animate-pulse rounded-2xl bg-white/8" />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="h-36 animate-pulse rounded-2xl bg-white/8" />
                <div className="h-36 animate-pulse rounded-2xl bg-white/8" />
              </div>
              <div className="h-64 animate-pulse rounded-2xl bg-white/8" />
            </div>
          ) : !authenticated ? (
            <section className="mx-auto max-w-xl rounded-2xl border border-white/12 bg-[#0b1f3a]/75 p-8 text-center text-white shadow-[0_24px_60px_rgba(0,0,0,0.35)] backdrop-blur-sm">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f59a1a]/15 text-[#f59a1a]">
                <LockKeyhole className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-display text-3xl font-bold">
                Staff preview
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                Unlock the admin panel first, then open a client account preview
                from there.
              </p>
              <div className="mt-7 flex justify-center">
                <Link
                  href="/admin"
                  className={buttonVariants({
                    size: "lg",
                    className:
                      "h-11 rounded-xl bg-[#f59a1a] px-6 text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]",
                  })}
                >
                  Go to admin
                </Link>
              </div>
            </section>
          ) : error || !client ? (
            <section className="mx-auto max-w-xl rounded-2xl border border-white/12 bg-[#0b1f3a]/75 p-8 text-center text-white shadow-[0_24px_60px_rgba(0,0,0,0.35)] backdrop-blur-sm">
              <h1 className="font-display text-3xl font-bold">
                Preview unavailable
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                {error || "This client account could not be loaded."}
              </p>
              <div className="mt-7 flex justify-center">
                <button
                  type="button"
                  onClick={() => router.push("/admin")}
                  className={buttonVariants({
                    size: "lg",
                    className:
                      "h-11 rounded-xl bg-[#f59a1a] px-6 text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]",
                  })}
                >
                  Back to admin
                </button>
              </div>
            </section>
          ) : (
            <ClientAccountDashboard
              client={client}
              balances={balances}
              preview={{
                canDownloadDocuments: staffRole === "admin",
              }}
              onSignOut={() => router.push("/admin")}
              onClientUpdated={() => undefined}
            />
          )}
        </div>
      </main>

      {showAccount ? <LiveSupportChat sourcePage="account" /> : null}
    </>
  );
}
