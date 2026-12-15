"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Headset,
  MessageCircle,
  Send,
  X,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
  visitorName: string;
  visitorEmail: string;
  sourcePage: string;
}

interface LiveSupportChatProps {
  sourcePage: "home" | "account";
  defaultName?: string;
  defaultEmail?: string;
}

export function openLiveSupportChat() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("dcs:open-support-chat"));
  }
}

export function LiveSupportChat({
  sourcePage,
  defaultName = "",
  defaultEmail = "",
}: LiveSupportChatProps) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<ChatSessionInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [telegramConnected, setTelegramConnected] = useState<boolean | null>(
    null,
  );
  const [visitorName, setVisitorName] = useState(defaultName);
  const [visitorEmail, setVisitorEmail] = useState(defaultEmail);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const knownSupportCountRef = useRef(0);
  const initializedRef = useRef(false);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const fetchMessages = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/messages", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        session: ChatSessionInfo | null;
        messages: ChatMessage[];
        telegramConnected: boolean;
      };
      setSession(data.session);
      setMessages(data.messages);
      setTelegramConnected(data.telegramConnected);

      const supportCount = data.messages.filter(
        (m) => m.sender === "support",
      ).length;
      if (!initializedRef.current) {
        knownSupportCountRef.current = supportCount;
        initializedRef.current = true;
      } else if (supportCount > knownSupportCountRef.current) {
        if (!openRef.current) {
          setUnreadCount(
            (prev) => prev + (supportCount - knownSupportCountRef.current),
          );
        }
        knownSupportCountRef.current = supportCount;
      }
    } catch {
      // Keep UI responsive during transient network hiccups
    }
  }, []);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      void fetchMessages();
    }, 0);
    const intervalMs = open ? 3500 : 15000;
    const id = window.setInterval(() => {
      void fetchMessages();
    }, intervalMs);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(id);
    };
  }, [open, fetchMessages]);

  useEffect(() => {
    function handleOpen() {
      setOpen(true);
      setUnreadCount(0);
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

    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: text,
          visitorName: visitorName.trim() || defaultName,
          visitorEmail: visitorEmail.trim() || defaultEmail,
          sourcePage,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        session?: ChatSessionInfo;
        message?: ChatMessage;
        telegramConnected?: boolean;
      };
      if (!res.ok) {
        setError(data.error || "Could not send message.");
        return;
      }
      if (data.session) setSession(data.session);
      if (typeof data.telegramConnected === "boolean") {
        setTelegramConnected(data.telegramConnected);
      }
      if (data.message) {
        setMessages((prev) => [...prev, data.message!]);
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
          className="flex h-[32rem] max-h-[calc(100vh-6rem)] w-[calc(100vw-2rem)] max-w-[23.5rem] flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_70px_-15px_rgba(11,31,58,0.35)]"
        >
          {/* Header */}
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
                  Real support specialist · Replies live via Telegram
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

          {/* Transparent status strip */}
          <div className="flex items-center gap-2 border-b bg-secondary/70 px-4 py-2 text-[11px] text-muted-foreground">
            {telegramConnected === false ? (
              <>
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#c97a00]" />
                <span>
                  Preview mode: add Telegram secrets in App Secrets to route
                  messages directly to your human support team.
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>
                  Direct to a human specialist on Telegram (no automated bot).
                </span>
              </>
            )}
          </div>

          {/* Optional visitor info before first message */}
          {!session && sourcePage === "home" ? (
            <div className="grid grid-cols-2 gap-2 border-b bg-white px-4 py-2.5">
              <Input
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Your name (optional)"
                aria-label="Your name"
                className="h-8 text-xs"
              />
              <Input
                value={visitorEmail}
                onChange={(e) => setVisitorEmail(e.target.value)}
                placeholder="Email (optional)"
                type="email"
                aria-label="Your email"
                className="h-8 text-xs"
              />
            </div>
          ) : null}

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#f7f9fc] px-4 py-3.5">
            {messages.length === 0 ? (
              <div className="rounded-xl border border-border bg-white p-3.5 text-sm text-muted-foreground shadow-2xs">
                <p className="font-medium text-foreground">
                  Need help with a case or your account?
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Write your question below. It goes directly to a live human
                  member of our support team on Telegram, and their reply will
                  appear right here.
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

          {/* Composer */}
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
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          setUnreadCount(0);
        }}
        className="group relative flex items-center gap-2.5 rounded-full bg-[#0b1f3a] px-4 py-3 text-sm font-semibold text-white shadow-[0_16px_40px_-8px_rgba(11,31,58,0.55)] ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:bg-[#122e55]"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </span>
        <MessageCircle className="h-4 w-4 text-[#f59a1a]" aria-hidden="true" />
        <span>Live Support</span>
        {unreadCount > 0 ? (
          <span className="ml-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#f59a1a] px-1.5 text-[11px] font-bold text-[#1a1205]">
            {unreadCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}
