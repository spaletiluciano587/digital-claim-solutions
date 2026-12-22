"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function SiteHeader({
  previewAsClient = false,
  homeOnly = false,
}: {
  previewAsClient?: boolean;
  homeOnly?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signedIn, setSignedIn] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    function loadAuth() {
      fetch("/api/account/me", { cache: "no-store" })
        .then((res) => res.json() as Promise<{ authenticated?: boolean }>)
        .then((data) => {
          if (cancelled) return;
          setSignedIn(Boolean(data.authenticated));
          setAuthReady(true);
        })
        .catch(() => {
          if (!cancelled) {
            setSignedIn(false);
            setAuthReady(true);
          }
        });
    }

    loadAuth();
    window.addEventListener("dcs:auth-changed", loadAuth);
    return () => {
      cancelled = true;
      window.removeEventListener("dcs:auth-changed", loadAuth);
    };
  }, [pathname]);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
    } catch {
      // Continue to signed-out UI even if the request fails.
    }
    setSignedIn(false);
    setSigningOut(false);
    window.dispatchEvent(new Event("dcs:auth-changed"));
    router.push("/");
    router.refresh();
  }

  const showClientNav = previewAsClient || signedIn;
  const navLinks = homeOnly || (!authReady && !previewAsClient)
    ? [{ href: "/", label: "Home" }]
    : showClientNav
      ? [
          { href: "/", label: "Home" },
          {
            href: previewAsClient ? pathname : "/account",
            label: "Account",
          },
        ]
      : [
          { href: "/", label: "Home" },
          { href: "/login", label: "Sign in" },
          { href: "/register", label: "Create account" },
        ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#8fb0d2]/75 bg-[#b7cce3]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5">
        <Link href="/" className="flex items-center gap-3">
          <Image
            src="/logo-dcs.png"
            alt="Digital Claim Solutions"
            width={48}
            height={48}
            priority
            className="h-12 w-12 shrink-0 object-contain"
          />
          <span className="leading-tight">
            <strong className="block font-display text-[0.95rem] font-bold text-[#0b1f3a]">
              Digital Claim
            </strong>
            <em className="block font-display text-[0.95rem] font-bold not-italic text-[#f59a1a]">
              Solutions
            </em>
          </span>
        </Link>

        <nav
          className="flex flex-wrap items-center gap-1"
          aria-label="Main navigation"
        >
          {navLinks.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-white text-[#0b1f3a] shadow-xs ring-1 ring-border"
                    : "text-muted-foreground hover:bg-white/80 hover:text-[#0b1f3a]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {!homeOnly && (previewAsClient || (authReady && signedIn)) ? (
            <button
              type="button"
              disabled={signingOut}
              onClick={() => {
                if (previewAsClient) {
                  router.push("/admin");
                  return;
                }
                void handleLogout();
              }}
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-white/80 hover:text-[#0b1f3a] disabled:opacity-60"
            >
              {signingOut ? "Logging out…" : "Logout"}
            </button>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
