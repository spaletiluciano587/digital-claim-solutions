"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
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

interface MeResponse {
  authenticated: boolean;
  client: ClientAccountProfile | null;
  balances: AccountBalances | null;
}

export default function AccountPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<ClientAccountProfile | null>(null);
  const [balances, setBalances] = useState<AccountBalances>(EMPTY_BALANCES);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/me", { cache: "no-store" })
      .then((res) => res.json() as Promise<MeResponse>)
      .then((data) => {
        if (cancelled) return;
        if (data.authenticated && data.client) {
          if (!data.client.profileCompleted) {
            router.replace(
              data.client.signupIntent === "case"
                ? "/onboarding?flow=case"
                : "/onboarding",
            );
            return;
          }
          if (
            data.client.signupIntent === "case" &&
            !data.client.caseDetailsCompleted
          ) {
            router.replace("/case-details");
            return;
          }
        }
        setClient(data.client);
        setBalances(data.balances ?? EMPTY_BALANCES);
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
    setBalances(EMPTY_BALANCES);
    setSigningOut(false);
    window.dispatchEvent(new Event("dcs:auth-changed"));
    router.refresh();
  }

  return (
    <>
      <SiteHeader homeOnly={Boolean(client)} />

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
          ) : !client ? (
            <section className="mx-auto max-w-xl rounded-2xl border border-white/12 bg-[#0b1f3a]/75 p-8 text-center text-white shadow-[0_24px_60px_rgba(0,0,0,0.35)] backdrop-blur-sm">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f59a1a]/15 text-[#f59a1a]">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-display text-3xl font-bold">
                Client account portal
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                Sign in to view your account balances and case status, or
                register in two quick steps to create your client account.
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
                    className:
                      "h-11 rounded-xl border-white/25 bg-white/5 px-6 text-sm font-semibold text-white hover:bg-white/10",
                  })}
                >
                  Client sign in
                </Link>
              </div>
            </section>
          ) : (
            <ClientAccountDashboard
              client={client}
              balances={balances}
              signingOut={signingOut}
              onSignOut={() => void handleSignOut()}
              onClientUpdated={(next) => {
                setClient((prev) => {
                  if (!prev) return prev;
                  const firstName = next.firstName ?? prev.firstName;
                  const middleName = next.middleName ?? prev.middleName;
                  const lastName = next.lastName ?? prev.lastName;
                  const fullName = [firstName, middleName, lastName]
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .join(" ");
                  return {
                    ...prev,
                    firstName,
                    middleName,
                    lastName,
                    fullName,
                    phone: next.phone ?? prev.phone,
                    country: next.country ?? prev.country,
                    age: next.age === undefined ? prev.age : next.age,
                    verificationStatus:
                      next.verificationStatus ?? prev.verificationStatus,
                  };
                });
              }}
            />
          )}
        </div>
      </main>

      <LiveSupportChat sourcePage="account" />
    </>
  );
}
