"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, FolderOpen } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/SiteHeader";
import { nextClientPath } from "@/lib/case-details";

interface MeResponse {
  authenticated: boolean;
  client: {
    profileCompleted: boolean;
    signupIntent: "account" | "case";
    caseDetailsCompleted: boolean;
    caseDetails?: {
      amountLost: string;
      approximateDates: string;
      companyNames: string;
      personNames: string;
      bankNames: string;
      cryptoExchanges: string;
    };
  } | null;
}

export default function CaseDetailsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  const [amountLost, setAmountLost] = useState("");
  const [approximateDates, setApproximateDates] = useState("");
  const [companyNames, setCompanyNames] = useState("");
  const [personNames, setPersonNames] = useState("");
  const [bankNames, setBankNames] = useState("");
  const [cryptoExchanges, setCryptoExchanges] = useState("");

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/me", { cache: "no-store" })
      .then((res) => res.json() as Promise<MeResponse>)
      .then((data) => {
        if (cancelled) return;
        setAuthenticated(data.authenticated);
        if (!data.authenticated || !data.client) {
          setLoading(false);
          return;
        }
        if (!data.client.profileCompleted) {
          router.replace("/onboarding?flow=case");
          return;
        }
        if (
          data.client.signupIntent !== "case" ||
          data.client.caseDetailsCompleted
        ) {
          router.replace(nextClientPath(data.client));
          return;
        }
        const details = data.client.caseDetails;
        if (details) {
          setAmountLost(details.amountLost);
          setApproximateDates(details.approximateDates);
          setCompanyNames(details.companyNames);
          setPersonNames(details.personNames);
          setBankNames(details.bankNames);
          setCryptoExchanges(details.cryptoExchanges);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/account/case-details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountLost: amountLost.trim(),
          approximateDates: approximateDates.trim(),
          companyNames: companyNames.trim(),
          personNames: personNames.trim(),
          bankNames: bankNames.trim(),
          cryptoExchanges: cryptoExchanges.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save your case details.");
        return;
      }
      router.push("/account");
      router.refresh();
    } catch {
      setError("Network error while saving case details. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
        {loading ? (
          <div className="h-96 animate-pulse rounded-2xl border bg-white" />
        ) : !authenticated ? (
          <div className="rounded-2xl border border-border bg-white p-7 text-center shadow-sm">
            <h1 className="font-display text-2xl font-bold text-[#0b1f3a]">
              Open a case first
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Create your case account, then complete personal and case details.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/register?flow=case"
                className={buttonVariants({
                  className:
                    "h-10 rounded-xl bg-[#f59a1a] px-5 font-semibold text-[#1a1205] hover:bg-[#e58e12]",
                })}
              >
                Open a case
              </Link>
              <Link
                href="/login"
                className={buttonVariants({
                  variant: "outline",
                  className: "h-10 rounded-xl px-5",
                })}
              >
                Sign in
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/12 px-3 py-1 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Step 1 done
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/12 px-3 py-1 text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Step 2 done
              </span>
              <span className="inline-flex items-center gap-2 rounded-full bg-[#0b1f3a] px-3 py-1 text-white">
                Step 3 of 3
              </span>
              <span className="text-muted-foreground">Case details</span>
            </div>

            <div className="rounded-2xl border border-border bg-white p-7 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
                  <FolderOpen className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
                    Tell us about your case
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Share what you remember so our investigators can start from
                    the strongest leads.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  Approximate amount lost
                  <Input
                    required
                    maxLength={200}
                    value={amountLost}
                    onChange={(e) => setAmountLost(e.target.value)}
                    placeholder="e.g. about 12,500 USD"
                    className="h-11"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Approximate dates
                  <Input
                    required
                    maxLength={200}
                    value={approximateDates}
                    onChange={(e) => setApproximateDates(e.target.value)}
                    placeholder="e.g. March–April 2025"
                    className="h-11"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Company names involved
                  <Textarea
                    required
                    maxLength={2000}
                    value={companyNames}
                    onChange={(e) => setCompanyNames(e.target.value)}
                    placeholder="Platforms, brokers, or companies you dealt with"
                    className="min-h-24"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Person names involved
                  <Textarea
                    required
                    maxLength={2000}
                    value={personNames}
                    onChange={(e) => setPersonNames(e.target.value)}
                    placeholder="Names of people who contacted or assisted you"
                    className="min-h-24"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Bank names used to transfer the amount
                  <Textarea
                    required
                    maxLength={2000}
                    value={bankNames}
                    onChange={(e) => setBankNames(e.target.value)}
                    placeholder="Banks or payment services you transferred from"
                    className="min-h-24"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Crypto exchanges used to buy crypto
                  <Textarea
                    required
                    maxLength={2000}
                    value={cryptoExchanges}
                    onChange={(e) => setCryptoExchanges(e.target.value)}
                    placeholder="e.g. Binance, Coinbase, Kraken, local OTC"
                    className="min-h-24"
                  />
                </label>

                {error ? (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </p>
                ) : null}

                <Button
                  type="submit"
                  disabled={saving}
                  className="mt-1 h-11 rounded-xl bg-[#f59a1a] text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]"
                >
                  {saving ? "Submitting case..." : "Submit case and open account"}
                </Button>
              </form>
            </div>
          </>
        )}
      </main>
    </>
  );
}
