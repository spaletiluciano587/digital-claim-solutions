"use client";

import Image from "next/image";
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
          <Image
            src="/logo-globe.png"
            alt="Digital Claim Solutions"
            width={40}
            height={40}
            priority
            className="h-10 w-10 rounded-xl object-contain bg-white p-0.5 shadow-sm ring-1 ring-border/70"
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
