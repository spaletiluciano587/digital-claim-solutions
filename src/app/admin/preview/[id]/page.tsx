"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, LockKeyhole } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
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

  const incomplete =
    client &&
    (!client.profileCompleted ||
      (client.signupIntent === "case" && !client.caseDetailsCompleted));

  return (
    <>
      <SiteHeader />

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

        <div className="relative mx-auto w-full max-w-5xl px-4 py-8 pb-24">
          {loading ? (
            <div className="space-y-4">
              <div className="h-16 animate-pulse rounded-2xl bg-white/8" />
              <div className="h-40 animate-pulse rounded-2xl bg-white/8" />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="h-36 animate-pulse rounded-2xl bg-white/8" />
                <div className="h-36 animate-pulse rounded-2xl bg-white/8" />
              </div>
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
            <div className="space-y-4">
              <section className="rounded-2xl border border-[#f59a1a]/35 bg-[#f59a1a]/15 px-5 py-4 text-white">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f59a1a]/20 text-[#f59a1a]">
                      <Eye className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f59a1a]">
                        {staffRole === "manager"
                          ? "Manager preview"
                          : "Admin preview"}
                      </p>
                      <h2 className="mt-1 font-display text-xl font-semibold">
                        This is how {client.fullName || client.email} sees their
                        account
                      </h2>
                      <p className="mt-1 text-sm text-white/70">
                        Balances, holdings, notes, and verification status match
                        the live client view. Editing is disabled so the preview
                        stays safe.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/admin"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                      className:
                        "h-9 rounded-lg border-white/20 bg-white/8 px-3.5 text-white hover:bg-white/12",
                    })}
                  >
                    Back to admin
                  </Link>
                </div>
                {incomplete ? (
                  <p className="mt-3 rounded-xl border border-white/10 bg-black/20 px-3.5 py-2.5 text-sm text-white/75">
                    This client has not finished registration yet, so they
                    currently see the signup steps instead of this finished
                    account screen.
                  </p>
                ) : null}
              </section>

              <ClientAccountDashboard
                client={client}
                balances={balances}
                preview={{
                  canDownloadDocuments: staffRole === "admin",
                }}
                onClientUpdated={() => undefined}
              />
            </div>
          )}
        </div>
      </main>
    </>
  );
}
