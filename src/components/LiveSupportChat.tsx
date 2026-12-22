"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Headset, MessageCircle, Send, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ChatMessage {
  id: number;
  sender: "visitor" | "support";
  senderName: string;
  body: string;
  createdAt: string;
}

interface ChatSessionInfo {
  shortCode: string;
  sourcePage: string;
}

interface LiveSupportChatProps {
  sourcePage: "home" | "account";
}

export function openLiveSupportChat() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("dcs:open-support-chat"));
  }
}

export function LiveSupportChat({ sourcePage }: LiveSupportChatProps) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<ChatSessionInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/account/me", { cache: "no-store" });
      const data = (await res.json()) as { authenticated?: boolean };
      const nextSignedIn = Boolean(data.authenticated);
      setSignedIn(nextSignedIn);
      setAuthReady(true);
      return nextSignedIn;
    } catch {
      setSignedIn(false);
      setAuthReady(true);
      return false;
    }
  }, []);

  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/messages", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated?: boolean;
        session: ChatSessionInfo | null;
        messages: ChatMessage[];
      };
      if (data.authenticated === false) {
        setSignedIn(false);
        setSession(null);
        setMessages([]);
        return;
      }
      setSession(data.session);
      setMessages(data.messages);
    } catch {
      // Keep UI responsive during transient network hiccups
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const initialTimer = window.setTimeout(() => {
      void checkAuth().then((ok) => {
        if (!cancelled && ok) void fetchMessages();
      });
    }, 0);
    const id = window.setInterval(() => {
      void checkAuth().then((ok) => {
        if (!cancelled && ok) void fetchMessages();
      });
    }, 8000);
    const onAuthChanged = () => {
      void checkAuth().then((ok) => {
        if (!cancelled && ok) void fetchMessages();
      });
    };
    window.addEventListener("dcs:auth-changed", onAuthChanged);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(id);
      window.removeEventListener("dcs:auth-changed", onAuthChanged);
    };
  }, [open, checkAuth, fetchMessages]);

  useEffect(() => {
    function handleOpen() {
      setOpen(true);
    }
    window.addEventListener("dcs:open-support-chat", handleOpen);
    return () =>
      window.removeEventListener("dcs:open-support-chat", handleOpen);
  }, []);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages.length]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    if (!signedIn) {
      setError("Please sign in to your account to send a message.");
      return;
    }

    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: text,
          sourcePage,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        session?: ChatSessionInfo;
        message?: ChatMessage;
        telegramConnected?: boolean;
        forwardedToTelegram?: boolean;
        telegramError?: string | null;
      };
      if (!res.ok) {
        if (res.status === 401) {
          setSignedIn(false);
        }
        setError(data.error || "Could not send message.");
        return;
      }
      if (data.session) setSession(data.session);
      if (data.message) {
        setMessages((prev) => [...prev, data.message!]);
      }
      if (
        data.telegramConnected &&
        data.forwardedToTelegram === false
      ) {
        setError(
          "Your message was saved, but live delivery failed. Please try again in a moment.",
        );
      }
      setDraft("");
    } catch {
      setError("Network error while sending. Please try again.");
    } finally {
      setSending(false);
    }
  }

  function formatTime(iso: string) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6">
      {open ? (
        <section
          aria-label="Live human support chat"
          className="flex h-[31rem] max-h-[calc(100vh-6rem)] w-[calc(100vw-2rem)] max-w-[23.5rem] flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_70px_-15px_rgba(11,31,58,0.35)]"
        >
          <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#0b1f3a] to-[#143563] px-4 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <div className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/12 text-[#f59a1a]">
                <Headset className="h-5 w-5" aria-hidden="true" />
                <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0b1f3a]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-bold tracking-tight text-white">
                    Live Human Support
                  </h2>
                  {session ? (
                    <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-white/90">
                      #{session.shortCode}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-white/75">
                  Real support specialist · Replies live
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close live chat"
              className="rounded-lg p-1 text-white/75 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#f7f9fc] px-4 py-3.5">
            {!authReady ? (
              <div className="h-24 animate-pulse rounded-xl border border-border bg-white" />
            ) : !signedIn ? (
              <div className="rounded-xl border border-border bg-white p-3.5 text-sm text-muted-foreground shadow-2xs">
                <p className="font-medium text-foreground">
                  Sign in to message live support
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Please log in to your client account before sending a message.
                  Live support chat is available after you sign in.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href="/login"
                    className={buttonVariants({
                      className:
                        "h-9 rounded-lg bg-[#0b1f3a] px-3 text-sm font-semibold text-white hover:bg-[#13325c]",
                    })}
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    className={buttonVariants({
                      variant: "outline",
                      className: "h-9 rounded-lg px-3 text-sm",
                    })}
                  >
                    Create account
                  </Link>
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="rounded-xl border border-border bg-white p-3.5 text-sm text-muted-foreground shadow-2xs">
                <p className="font-medium text-foreground">
                  Need help with a case or your account?
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Write your question below. A live human member of our support
                  team will receive it and reply right here.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isVisitor = msg.sender === "visitor";
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isVisitor ? "items-end" : "items-start"
                    }`}
                  >
                    <span className="mb-1 px-1 text-[10px] font-medium text-muted-foreground">
                      {isVisitor
                        ? "You"
                        : `${msg.senderName || "Support Specialist"} · Live Support`}
                      {msg.createdAt ? ` · ${formatTime(msg.createdAt)}` : ""}
                    </span>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                        isVisitor
                          ? "rounded-br-sm bg-[#0b1f3a] text-white"
                          : "rounded-bl-sm border border-[#f59a1a]/35 bg-white text-foreground shadow-2xs"
                      }`}
                    >
                      {msg.body}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={listEndRef} />
          </div>

          {error ? (
            <p className="border-t bg-red-50 px-4 py-1.5 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          {signedIn ? (
            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t bg-white p-3"
            >
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask our human support team..."
                aria-label="Message to live support"
                maxLength={1000}
                className="h-10 flex-1 text-sm"
              />
              <Button
                type="submit"
                size="icon"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="h-10 w-10 shrink-0 rounded-xl bg-[#f59a1a] text-[#1a1205] hover:bg-[#e58d12]"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          ) : (
            <div className="border-t bg-white px-4 py-3 text-xs text-muted-foreground">
              Sign in to your account to send a message.
            </div>
          )}
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="group relative flex items-center gap-2.5 rounded-full bg-[#0b1f3a] px-4 py-3 text-sm font-semibold text-white shadow-[0_16px_40px_-8px_rgba(11,31,58,0.55)] ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:bg-[#122e55]"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        <MessageCircle className="h-4 w-4 text-[#f59a1a]" aria-hidden="true" />
        <span>Live Support</span>
      </button>
    </div>
  );
}
