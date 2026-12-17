"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ArrowRight, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteHeader } from "@/components/SiteHeader";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCaseFlow = searchParams.get("flow") === "case";
  const stepLabel = isCaseFlow ? "Step 1 of 3" : "Step 1 of 2";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const nextHref = useMemo(
    () => (isCaseFlow ? "/onboarding?flow=case" : "/onboarding"),
    [isCaseFlow],
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          intent: isCaseFlow ? "case" : "account",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ||
            (isCaseFlow
              ? "Could not start your case."
              : "Could not create your account."),
        );
        return;
      }
      router.push(nextHref);
      router.refresh();
    } catch {
      setError(
        isCaseFlow
          ? "Network error while opening your case. Please try again."
          : "Network error while creating your account. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12">
      <div className="mb-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.14em]">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#0b1f3a] px-3 py-1 text-white">
          {stepLabel}
        </span>
        <span className="text-muted-foreground">Account credentials</span>
      </div>

      <div className="rounded-2xl border border-border bg-white p-7 shadow-sm">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
          {isCaseFlow ? "Open a case" : "Create your account"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isCaseFlow
            ? "Set your email and password first. Next you will add personal details, then case information."
            : "Set your email and password first. On the next step, you will fill in your personal details for your account."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium">
            Email address
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 pl-9"
              />
            </div>
          </label>

          <label className="grid gap-1.5 text-sm font-medium">
            Password
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="h-11 pl-9"
              />
            </div>
          </label>

          <label className="grid gap-1.5 text-sm font-medium">
            Confirm password
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="h-11 pl-9"
              />
            </div>
          </label>

          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={submitting}
            className="mt-1 h-11 rounded-xl bg-[#f59a1a] text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]"
          >
            {submitting
              ? isCaseFlow
                ? "Starting case..."
                : "Creating account..."
              : "Continue to Step 2"}
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#0b1f3a] underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
        {isCaseFlow ? (
          <p className="mt-3 text-center text-sm text-muted-foreground">
            Only need an account?{" "}
            <Link
              href="/register"
              className="font-semibold text-[#0b1f3a] underline-offset-4 hover:underline"
            >
              Create account
            </Link>
          </p>
        ) : null}
      </div>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <>
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12">
            <div className="h-96 animate-pulse rounded-2xl border bg-white" />
          </main>
        }
      >
        <RegisterForm />
      </Suspense>
    </>
  );
}
