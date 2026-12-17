"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SiteHeader } from "@/components/SiteHeader";
import { nextClientPath } from "@/lib/case-details";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        client?: {
          profileCompleted?: boolean;
          signupIntent?: "account" | "case";
          caseDetailsCompleted?: boolean;
        };
      };
      if (!res.ok) {
        setError(data.error || "Invalid email or password.");
        return;
      }
      router.push(
        nextClientPath({
          profileCompleted: Boolean(data.client?.profileCompleted),
          signupIntent: data.client?.signupIntent === "case" ? "case" : "account",
          caseDetailsCompleted: Boolean(data.client?.caseDetailsCompleted),
        }),
      );
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12">
        <div className="rounded-2xl border border-border bg-white p-7 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Client portal
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
            Sign in to your account
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter the email and password you registered with.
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
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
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
              className="mt-1 h-11 rounded-xl bg-[#0b1f3a] text-sm font-semibold text-white hover:bg-[#13325c]"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            New here?{" "}
            <Link
              href="/register"
              className="font-semibold text-[#0b1f3a] underline-offset-4 hover:underline"
            >
              Create your account
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
