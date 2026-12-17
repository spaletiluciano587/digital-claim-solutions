"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CheckCircle2, UserCheck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteHeader } from "@/components/SiteHeader";
import { nextClientPath } from "@/lib/case-details";
import { COUNTRIES } from "@/lib/countries";

interface MeClient {
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  phone: string;
  country: string;
  age: number | null;
  profileCompleted: boolean;
  signupIntent: "account" | "case";
  caseDetailsCompleted: boolean;
}

interface MeResponse {
  authenticated: boolean;
  client: MeClient | null;
}

function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const flowHint = searchParams.get("flow") === "case";
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isCaseFlow, setIsCaseFlow] = useState(flowHint);

  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [age, setAge] = useState("");

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/me", { cache: "no-store" })
      .then((res) => res.json() as Promise<MeResponse>)
      .then((data) => {
        if (cancelled) return;
        setAuthenticated(data.authenticated);
        if (data.client) {
          const caseFlow = flowHint || data.client.signupIntent === "case";
          setIsCaseFlow(caseFlow);
          if (
            data.client.profileCompleted &&
            caseFlow &&
            !data.client.caseDetailsCompleted
          ) {
            router.replace("/case-details");
            return;
          }
          setIsEditing(data.client.profileCompleted);
          setFirstName(data.client.firstName);
          setMiddleName(data.client.middleName);
          setLastName(data.client.lastName);
          setPhone(data.client.phone);
          setCountry(data.client.country);
          setAge(data.client.age !== null ? String(data.client.age) : "");
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [flowHint, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      setError("Please enter a valid age between 18 and 120.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          middleName: middleName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          country: country.trim(),
          age: parsedAge,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        client?: MeClient;
      };
      if (!res.ok) {
        setError(data.error || "Could not save your details.");
        return;
      }
      const client = data.client;
      if (client) {
        router.push(
          isCaseFlow || client.signupIntent === "case"
            ? nextClientPath({
                profileCompleted: true,
                signupIntent: "case",
                caseDetailsCompleted: client.caseDetailsCompleted,
              })
            : "/account",
        );
      } else {
        router.push(isCaseFlow ? "/case-details" : "/account");
      }
      router.refresh();
    } catch {
      setError("Network error while saving your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
      {loading ? (
        <div className="h-96 animate-pulse rounded-2xl border bg-white" />
      ) : !authenticated ? (
        <div className="rounded-2xl border border-border bg-white p-7 text-center shadow-sm">
          <h1 className="font-display text-2xl font-bold text-[#0b1f3a]">
            {isCaseFlow ? "Open a case first" : "Create an account first"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Register with your email and password before filling in your
            personal details.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={isCaseFlow ? "/register?flow=case" : "/register"}
              className={buttonVariants({
                className:
                  "h-10 rounded-xl bg-[#f59a1a] px-5 font-semibold text-[#1a1205] hover:bg-[#e58e12]",
              })}
            >
              {isCaseFlow ? "Open a case" : "Create account"}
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
            <span className="inline-flex items-center gap-2 rounded-full bg-[#0b1f3a] px-3 py-1 text-white">
              {isCaseFlow ? "Step 2 of 3" : "Step 2 of 2"}
            </span>
            <span className="text-muted-foreground">Personal details</span>
          </div>

          <div className="rounded-2xl border border-border bg-white p-7 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0b1f3a] text-[#f59a1a]">
                <UserCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b1f3a] sm:text-3xl">
                  {isEditing
                    ? "Update your information"
                    : "Complete your information"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {isCaseFlow && !isEditing
                    ? "After this, you will add case details on the next step."
                    : "Your name will appear in your client account once saved."}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium">
                  First name
                  <Input
                    required
                    maxLength={60}
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="h-11"
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  <span>
                    Middle name{" "}
                    <span className="font-normal text-muted-foreground">
                      (optional)
                    </span>
                  </span>
                  <Input
                    maxLength={60}
                    autoComplete="additional-name"
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                    placeholder="Middle name"
                    className="h-11"
                  />
                </label>
              </div>

              <label className="grid gap-1.5 text-sm font-medium">
                Last name
                <Input
                  required
                  maxLength={60}
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Last name"
                  className="h-11"
                />
              </label>

              <label className="grid gap-1.5 text-sm font-medium">
                <span>
                  Phone number{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                </span>
                <Input
                  type="tel"
                  maxLength={30}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 010 2030"
                  className="h-11"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
                <label className="grid gap-1.5 text-sm font-medium">
                  Country
                  <select
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    autoComplete="country-name"
                    className="h-11 rounded-lg border border-input bg-white px-3 text-sm"
                  >
                    <option value="">Select your country</option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  Age
                  <Input
                    type="number"
                    required
                    min={18}
                    max={120}
                    inputMode="numeric"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 32"
                    className="h-11"
                  />
                </label>
              </div>

              {error ? (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </p>
              ) : null}

              <div className="mt-2 flex flex-wrap gap-3">
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 flex-1 rounded-xl bg-[#f59a1a] text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]"
                >
                  {saving
                    ? "Saving..."
                    : isEditing
                      ? "Save changes"
                      : isCaseFlow
                        ? "Continue to case details"
                        : "Finish and open my account"}
                </Button>
                {isEditing ? (
                  <Link
                    href="/account"
                    className={buttonVariants({
                      variant: "outline",
                      className: "h-11 rounded-xl px-5",
                    })}
                  >
                    Cancel
                  </Link>
                ) : null}
              </div>
            </form>
          </div>
        </>
      )}
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <>
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
            <div className="h-96 animate-pulse rounded-2xl border bg-white" />
          </main>
        }
      >
        <OnboardingForm />
      </Suspense>
    </>
  );
}
