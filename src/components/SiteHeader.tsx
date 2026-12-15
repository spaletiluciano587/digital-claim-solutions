"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/account", label: "Client account" },
  { href: "/register", label: "Create account" },
  { href: "/login", label: "Sign in" },
  { href: "/admin", label: "Admin" },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5">
        <Link href="/" className="flex items-center gap-3">
          <span
            className="relative grid h-9 w-9 place-items-center rounded-xl bg-[#0b1f3a] font-display text-base font-extrabold text-white shadow-sm"
            aria-hidden="true"
          >
            D
            <span className="absolute right-1.5 bottom-1.5 h-1.5 w-2.5 -rotate-45 border-b-[2.5px] border-l-[2.5px] border-[#f59a1a]" />
          </span>
          <span className="leading-tight">
            <strong className="block font-display text-[0.95rem] font-bold text-[#0b1f3a]">
              Digital Claim
            </strong>
            <em className="block font-display text-[0.95rem] font-bold not-italic text-[#f59a1a]">
              Solutions
            </em>
          </span>
        </Link>

        <nav className="flex flex-wrap items-center gap-1" aria-label="Main navigation">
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
        </nav>
      </div>
    </header>
  );
}
