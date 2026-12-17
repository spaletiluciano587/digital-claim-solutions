"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bitcoin,
  Check,
  ChevronDown,
  Headset,
  MessageCircle,
  Search,
  ShieldCheck,
  Snowflake,
  Upload,
  UserPlus,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { HeroGlobe3D } from "@/components/HeroGlobe3D";
import { Tilt3DCard } from "@/components/Tilt3DCard";
import {
  LiveSupportChat,
  openLiveSupportChat,
} from "@/components/LiveSupportChat";

const services = [
  {
    icon: Search,
    title: "Transaction tracing",
    text: "We follow the movement of funds across wallets, exchanges and blockchains to map where your assets went.",
  },
  {
    icon: ShieldCheck,
    title: "Case investigation",
    text: "Our experienced investigators review every detail you share and build a clear, evidence-based case file.",
  },
  {
    icon: Snowflake,
    title: "Locate & freeze",
    text: "Working with international law enforcement, including INTERPOL channels, we pursue having traced funds frozen so they can be claimed.",
  },
];

const leadership = [
  {
    name: "Malcolm Wright",
    role: "Chief Executive Officer",
    photo: "/team/malcolm-wright.jpg",
    bio: "Malcolm leads Digital Claim Solutions with decades of experience across virtual-asset regulation, compliance and financial crime. He has held senior roles at BitMEX and Revolut, contributed to Dubai’s Virtual Asset Regulatory Authority, and helped shape global Travel Rule standards including IVMS101.",
  },
  {
    name: "Martina Weimert",
    role: "Chief of Staff",
    photo: "/team/martina-weimert.jpg",
    bio: "Martina brings more than 20 years in international payments, fintech and blockchain. She previously led EPI Company, headed European payments work at Oliver Wyman, and held senior roles at Capgemini and Deutsche Bank in France, coordinating complex cross-border programmes.",
  },
  {
    name: "Jan-Oliver Sell",
    role: "Financial Director",
    photo: "/team/jan-oliver-sell.jpg",
    bio: "Jan-Oliver oversees financial direction with two decades of leadership across asset management and crypto infrastructure. He previously served as Managing Director of Coinbase Germany, securing BaFin’s first crypto custody licence, and held leadership roles at Binance and iFunded after senior City of London fund roles.",
  },
];

const steps = [
  {
    icon: UserPlus,
    title: "Create your account",
    text: "Register in under a minute with just your name and email.",
  },
  {
    icon: Upload,
    title: "Share your case",
    text: "Describe what happened and upload screenshots or photos that help our investigation.",
  },
  {
    icon: MessageCircle,
    title: "Talk to our team",
    text: "Follow progress and chat with a live human investigator any time.",
  },
];

const networks = [
  "Bitcoin",
  "Ethereum",
  "Tron",
  "BNB Chain",
  "Solana",
  "USDT & USDC",
];

const evidenceItems = [
  { id: "hash", label: "A transaction hash or ID" },
  { id: "wallet", label: "Wallet addresses you sent to or received from" },
  { id: "amount", label: "The approximate amount and date" },
  { id: "screens", label: "Screenshots of chats, emails, or the exchange" },
  { id: "story", label: "A short description of what happened" },
];

const faqs = [
  {
    q: "Do you guarantee I will get my crypto back?",
    a: "No. Tracing shows where funds moved and builds the evidence file. Whether assets can be frozen or returned depends on the exchanges, the destination, and the authorities involved. We tell you what the trace shows, including when recovery is unlikely.",
  },
  {
    q: "What should I send with my case?",
    a: "Transaction hashes, wallet addresses, amounts, dates, and screenshots of the conversation or platform. The checklist on this page shows what helps most. You can still open a case if you only have part of that.",
  },
  {
    q: "How do I follow the investigation?",
    a: "After you create an account and submit your case, you can message a live human support specialist from your client area or right on this page.",
  },
  {
    q: "Can you freeze a wallet yourselves?",
    a: "We do not control wallets or exchanges. A freeze has to come from the platform holding the funds or from law enforcement. Our work is the trace and the case file used to request that.",
  },
  {
    q: "Which assets can you trace?",
    a: "We regularly trace Bitcoin, Ethereum, Tron, BNB Chain, Solana, and major stablecoins such as USDT and USDC. If your asset is not listed, include the network name when you open the case.",
  },
];

export default function HomePage() {
  const [checked, setChecked] = useState<string[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const readyCount = checked.length;

  function toggleEvidence(id: string) {
    setChecked((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  return (
    <>
      <SiteHeader />

      <main className="flex-1">
        {/* 3D Hero Section */}
        <section className="relative overflow-hidden text-white">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-no-repeat bg-[position:left_center] sm:bg-[position:20%_center] lg:bg-[position:12%_35%]"
            style={{ backgroundImage: "url('/hero-documents.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#061121]/78 via-[#0b1f3a]/72 to-[#061121]/88"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#061121]/85 via-[#0b1f3a]/35 to-[#061121]/55"
          />
          <div
            aria-hidden="true"
            className="hero-grid-floor pointer-events-none absolute inset-x-0 bottom-0 h-72"
          />

          <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 lg:grid-cols-[1.04fr_0.96fr] lg:gap-8 lg:py-24">
            <div>
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#f59a1a]/45 bg-[#f59a1a]/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#f59a1a]">
                Crypto fraud investigation
              </p>
              <h1 className="max-w-3xl font-display text-3xl font-semibold leading-[1.12] tracking-[-0.03em] sm:text-5xl lg:text-[3.3rem]">
                <span className="block">Every transaction leaves a trail.</span>
                <span className="mt-1 block whitespace-nowrap">
                  We follow it.
                </span>
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85">
                Digital Claim Solutions traces crypto transactions and
                investigates client cases, working to get lost funds found,
                frozen and ready for you to claim.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className={buttonVariants({
                    size: "lg",
                    className:
                      "h-11 rounded-xl bg-[#f59a1a] px-6 text-sm font-semibold text-[#1a1205] shadow-[0_10px_30px_-10px_rgba(245,154,26,0.7)] hover:bg-[#e58e12]",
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
                      "h-11 rounded-xl border-white/30 bg-white/5 px-5 text-sm font-semibold text-white hover:bg-white/12 hover:text-white",
                  })}
                >
                  Client sign in
                </Link>
                <Button
                  type="button"
                  size="lg"
                  variant="ghost"
                  onClick={openLiveSupportChat}
                  className="h-11 rounded-xl px-4 text-sm font-semibold text-white hover:bg-white/10 hover:text-white"
                >
                  <Headset className="mr-1.5 h-4 w-4 text-[#f59a1a]" />
                  Ask live support
                </Button>
              </div>
            </div>

            <HeroGlobe3D />
          </div>
        </section>

        {/* Networks Strip */}
        <section className="border-b border-border/70 bg-background">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Networks we trace
            </p>
            <ul className="flex flex-wrap gap-2">
              {networks.map((network) => (
                <li
                  key={network}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-white/80 px-3.5 py-1.5 text-sm font-semibold text-foreground shadow-2xs transition duration-200 hover:-translate-y-0.5 hover:border-[#f59a1a]/60 hover:shadow-md"
                >
                  <Bitcoin
                    className="h-3.5 w-3.5 text-[#f59a1a]"
                    aria-hidden="true"
                  />
                  {network}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* What We Do — 3D Tilt Cards */}
        <section className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
            What we do
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {services.map((s) => (
              <Tilt3DCard
                key={s.title}
                className="rounded-2xl border border-border bg-white p-7 shadow-[0_14px_34px_-22px_rgba(11,31,58,0.4)] hover:border-[#f59a1a]/45 hover:shadow-[0_26px_54px_-22px_rgba(11,31,58,0.35)]"
              >
                <div className="layer-z-md inline-grid h-12 w-12 place-items-center rounded-xl bg-[#f59a1a]/12 text-[#f59a1a] shadow-xs">
                  <s.icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="layer-z-sm mt-5 font-display text-xl font-semibold text-[#0b1f3a]">
                  {s.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {s.text}
                </p>
              </Tilt3DCard>
            ))}
          </div>
        </section>

        {/* How It Works — 3D Elevated Steps */}
        <section className="bg-secondary/90">
          <div className="mx-auto max-w-6xl px-4 py-20">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
              How it works
            </h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <Tilt3DCard
                    maxTilt={6}
                    className="rounded-2xl border border-border/90 bg-white/90 p-6 shadow-sm"
                  >
                    <span className="layer-z-md block font-display text-5xl font-bold text-[#0b1f3a]/15">
                      0{i + 1}
                    </span>
                    <h3 className="layer-z-sm mt-3 flex items-center gap-2 font-display text-xl font-semibold text-[#0b1f3a]">
                      <s.icon
                        className="h-5 w-5 text-[#f59a1a]"
                        aria-hidden="true"
                      />
                      {s.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {s.text}
                    </p>
                  </Tilt3DCard>
                </li>
              ))}
            </ol>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link
                href="/register"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "h-11 rounded-xl bg-[#0b1f3a] px-6 text-sm font-semibold text-white hover:bg-[#13325c]",
                })}
              >
                Create your account
              </Link>
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={openLiveSupportChat}
                className="h-11 rounded-xl bg-white px-5 text-sm font-semibold"
              >
                Chat with a human specialist
              </Button>
            </div>
          </div>
        </section>

        {/* Case Readiness Checklist */}
        <section className="mx-auto max-w-6xl px-4 py-20">
          <div className="grid gap-10 lg:grid-cols-[1.12fr_0.88fr] lg:items-start">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
                See if your case is ready
              </h2>
              <p className="mt-3 max-w-xl text-muted-foreground">
                Tick what you already have. You can open a case with any of
                these. More evidence makes the trace faster and more precise.
              </p>
              <ul className="mt-7 space-y-3">
                {evidenceItems.map((item) => {
                  const isOn = checked.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggleEvidence(item.id)}
                        aria-pressed={isOn}
                        className={`flex w-full items-center gap-3.5 rounded-xl border bg-white px-4 py-3.5 text-left transition duration-150 ${
                          isOn
                            ? "border-[#f59a1a]/60 shadow-[0_0_0_3px_rgba(245,154,26,0.12)]"
                            : "border-border hover:-translate-y-0.5 hover:border-[#f59a1a]/40 hover:shadow-xs"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                            isOn
                              ? "border-[#f59a1a] bg-[#f59a1a] text-[#1a1205]"
                              : "border-input bg-background"
                          }`}
                        >
                          {isOn ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : null}
                        </span>
                        <span className="text-sm font-semibold text-foreground sm:text-base">
                          {item.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="lg:sticky lg:top-24">
              <Tilt3DCard
                maxTilt={5}
                className="rounded-2xl border border-border bg-white p-7 shadow-[0_18px_40px_-24px_rgba(11,31,58,0.45)]"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Your checklist
                </p>
                <p className="layer-z-sm mt-3 font-display text-4xl font-bold text-[#0b1f3a]">
                  {readyCount}
                  <span className="text-2xl text-muted-foreground">
                    {" "}
                    / {evidenceItems.length}
                  </span>
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  {readyCount === 0
                    ? "Start with whatever you remember: a wallet address, a date, or a screenshot is enough to open the file."
                    : readyCount < 3
                      ? "You have a starting point. Add hashes or screenshots in the case form if you find them later."
                      : "This is a strong file. Open the case and our team can start from what you already collected."}
                </p>
                <Link
                  href="/register?flow=case"
                  className={buttonVariants({
                    size: "lg",
                    className:
                      "mt-6 h-11 w-full rounded-xl bg-[#f59a1a] text-sm font-semibold text-[#1a1205] hover:bg-[#e58e12]",
                  })}
                >
                  Open a case
                </Link>
              </Tilt3DCard>
            </div>
          </div>
        </section>

        {/* Leadership */}
        <section className="border-t bg-[linear-gradient(180deg,#f3f5f8_0%,#e6e9ef_100%)]">
          <div className="mx-auto max-w-6xl px-4 py-20">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f59a1a]">
                Leadership
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#0b1f3a] sm:text-4xl">
                The people behind the casework
              </h2>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                Our senior team brings regulatory, payments and crypto-operations
                experience to every investigation we open.
              </p>
            </div>

            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {leadership.map((person) => (
                <article key={person.name} className="group">
                  <div className="overflow-hidden rounded-2xl border border-[#0b1f3a]/12 bg-[#0b1f3a] shadow-[0_18px_40px_rgba(11,31,58,0.12)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={person.photo}
                      alt={`${person.name}, ${person.role}`}
                      className="aspect-[4/5] w-full object-cover object-top transition duration-500 group-hover:scale-[1.02]"
                    />
                  </div>
                  <h3 className="mt-5 font-display text-2xl font-semibold text-[#0b1f3a]">
                    {person.name}
                  </h3>
                  <p className="mt-1 text-sm font-semibold uppercase tracking-[0.12em] text-[#f59a1a]">
                    {person.role}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {person.bio}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="border-t bg-secondary/90">
          <div className="mx-auto max-w-3xl px-4 py-20">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0b1f3a]">
              Questions before you start
            </h2>
            <div className="mt-8 divide-y rounded-2xl border border-border bg-white shadow-2xs">
              {faqs.map((item, index) => {
                const isOpen = openFaq === index;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-foreground"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : index)}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-[#f59a1a] transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen ? (
                      <p className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                        {item.a}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing 3D CTA Banner */}
        <section className="mx-auto max-w-6xl px-4 py-20">
          <Tilt3DCard
            maxTilt={4}
            className="hero-surface overflow-hidden rounded-[2rem] px-6 py-14 text-center text-white shadow-[0_26px_64px_-24px_rgba(8,22,40,0.75)] sm:px-12"
          >
            <h2 className="layer-z-sm font-display text-3xl font-bold sm:text-4xl">
              Bring us the trail. We will map it.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-white/80 sm:text-lg">
              Create an account, tell us what happened, or start a live chat
              with a human support specialist right now.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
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
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={openLiveSupportChat}
                className="h-11 rounded-xl border-white/30 bg-white/5 px-5 text-sm font-semibold text-white hover:bg-white/12 hover:text-white"
              >
                <Headset className="mr-1.5 h-4 w-4 text-[#f59a1a]" />
                Chat with live support
              </Button>
            </div>
          </Tilt3DCard>
        </section>
      </main>

      <footer className="border-t border-border/70 bg-background py-6 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4">
          <p>Digital Claim Solutions · digitalclaimsolutions.org</p>
          <p className="flex items-center gap-3">
            <Link href="/account" className="hover:text-[#0b1f3a]">
              Client account
            </Link>
            <span>·</span>
            <Link href="/login" className="hover:text-[#0b1f3a]">
              Sign in
            </Link>
          </p>
        </div>
      </footer>

      <LiveSupportChat sourcePage="home" />
    </>
  );
}
