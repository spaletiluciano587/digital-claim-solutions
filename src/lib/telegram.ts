import { sql } from "@/lib/db";

interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TelegramMessage {
  message_id: number;
  chat?: { id: number | string };
  from?: TelegramUser;
  text?: string;
  reply_to_message?: {
    message_id: number;
    text?: string;
  };
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeBotToken(raw: string): string {
  const cleaned = stripWrappingQuotes(raw);
  const match = cleaned.match(/(\d+:[A-Za-z0-9_-]+)/);
  return match?.[1] ?? cleaned;
}

function normalizeSupportChatId(raw: string): string {
  let cleaned = stripWrappingQuotes(raw);
  cleaned = cleaned.replace(/^id\s*[:=]\s*/i, "").trim();
  cleaned = cleaned.replace(/[,\s]/g, "");
  return cleaned;
}

function getTelegramConfig(): { botToken: string; supportChatId: string } {
  return {
    botToken: normalizeBotToken(process.env.TELEGRAM_BOT_TOKEN ?? ""),
    supportChatId: normalizeSupportChatId(
      process.env.TELEGRAM_SUPPORT_CHAT_ID ?? "",
    ),
  };
}

export function isTelegramConfigured(): boolean {
  const { botToken, supportChatId } = getTelegramConfig();
  return botToken.length > 0 && supportChatId.length > 0;
}

export type TelegramForwardResult = {
  messageId: number | null;
  error: string | null;
};

export async function forwardVisitorMessageToTelegram(params: {
  shortCode: string;
  sourcePage: string;
  body: string;
}): Promise<TelegramForwardResult> {
  const { botToken, supportChatId } = getTelegramConfig();
  if (!botToken || !supportChatId) {
    return { messageId: null, error: "Telegram secrets are not configured." };
  }
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(botToken)) {
    return {
      messageId: null,
      error:
        "TELEGRAM_BOT_TOKEN looks invalid. Copy the full token from BotFather → /mybots → API Token.",
    };
  }
  if (!/^-?\d+$/.test(supportChatId)) {
    return {
      messageId: null,
      error:
        "TELEGRAM_SUPPORT_CHAT_ID must be digits only (your numeric Id from @userinfobot), with no @ or letters.",
    };
  }

  const pageLabel =
    params.sourcePage === "account" ? "Client Account" : "Main Page";

  const text = [
    `Live Support [#${params.shortCode}]`,
    `Source: ${pageLabel}`,
    "",
    params.body,
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: supportChatId,
          text,
        }),
        signal: controller.signal,
      },
    );
    const payload = (await res.json().catch(() => null)) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    } | null;

    if (
      payload?.ok &&
      typeof payload.result?.message_id === "number"
    ) {
      return { messageId: payload.result.message_id, error: null };
    }

    const description = payload?.description?.trim() || "";
    if (/chat not found/i.test(description)) {
      return {
        messageId: null,
        error:
          "Telegram chat not found. Re-check TELEGRAM_SUPPORT_CHAT_ID and open your bot chat, then press Start.",
      };
    }
    if (/can't initiate conversation|bot was blocked|forbidden/i.test(description)) {
      return {
        messageId: null,
        error:
          "Telegram blocked delivery. Open your bot chat and press Start, then try again.",
      };
    }
    if (/unauthorized/i.test(description)) {
      return {
        messageId: null,
        error:
          "TELEGRAM_BOT_TOKEN was rejected. Copy a fresh API Token from BotFather.",
      };
    }
    return {
      messageId: null,
      error:
        description ||
        "Telegram delivery failed. Re-check both App Secrets and try again.",
    };
  } catch {
    return {
      messageId: null,
      error: "Could not reach Telegram. Please try again in a moment.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function syncTelegramReplies(): Promise<void> {
  const { botToken, supportChatId } = getTelegramConfig();
  if (!botToken || !supportChatId) return;

  const lockRows = await sql<{ last_update_id: string | number }>(
    `update telegram_sync_state
     set last_synced_at = now()
     where id = 1
       and last_synced_at < now() - interval '8 seconds'
     returning last_update_id`,
  );
  if (lockRows.length === 0) return;

  const lastUpdateId = Number(lockRows[0].last_update_id ?? 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  let updates: TelegramUpdate[] = [];
  try {
    const query = new URLSearchParams({
      offset: String(lastUpdateId + 1),
      limit: "50",
      allowed_updates: JSON.stringify(["message"]),
    });
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/getUpdates?${query.toString()}`,
      { signal: controller.signal },
    );
    if (!res.ok) return;
    const payload = (await res.json()) as {
      ok?: boolean;
      result?: TelegramUpdate[];
    };
    if (!payload.ok || !Array.isArray(payload.result)) return;
    updates = payload.result;
  } catch {
    return;
  } finally {
    clearTimeout(timer);
  }

  let maxUpdateId = lastUpdateId;

  for (const update of updates) {
    if (update.update_id > maxUpdateId) {
      maxUpdateId = update.update_id;
    }
    const msg = update.message;
    if (!msg || typeof msg.text !== "string") continue;
    if (String(msg.chat?.id ?? "") !== supportChatId) continue;
    if (msg.from?.is_bot) continue;

    let replyText = msg.text.trim();
    if (!replyText) continue;

    let sessionId: string | null = null;

    if (typeof msg.reply_to_message?.message_id === "number") {
      const matched = await sql<{ session_id: string }>(
        "select session_id from chat_messages where telegram_message_id = $1 limit 1",
        [msg.reply_to_message.message_id],
      );
      if (matched.length > 0) {
        sessionId = matched[0].session_id;
      }
    }

    if (!sessionId && typeof msg.reply_to_message?.text === "string") {
      const tagMatch = msg.reply_to_message.text.match(/\[#([A-Za-z0-9]{4,12})\]/);
      if (tagMatch) {
        const matched = await sql<{ id: string }>(
          "select id from chat_sessions where upper(short_code) = upper($1) limit 1",
          [tagMatch[1]],
        );
        if (matched.length > 0) {
          sessionId = matched[0].id;
        }
      }
    }

    if (!sessionId) {
      const prefixMatch = replyText.match(
        /^(?:\/reply\s+|#)([A-Za-z0-9]{4,12})[:\s-]+([\s\S]+)$/,
      );
      if (prefixMatch) {
        const matched = await sql<{ id: string }>(
          "select id from chat_sessions where upper(short_code) = upper($1) limit 1",
          [prefixMatch[1]],
        );
        if (matched.length > 0) {
          sessionId = matched[0].id;
          replyText = prefixMatch[2].trim();
        }
      }
    }

    // Plain text with no reply/prefix: only when exactly one active visitor chat
    // exists, so a support reply cannot land on a different client's session.
    if (!sessionId) {
      const recent = await sql<{ id: string }>(
        `select cs.id
         from chat_sessions cs
         where exists (
           select 1
           from chat_messages cm
           where cm.session_id = cs.id
             and cm.sender = 'visitor'
         )
           and cs.updated_at > now() - interval '2 hours'
         order by cs.updated_at desc
         limit 2`,
      );
      if (recent.length === 1) {
        sessionId = recent[0].id;
      }
    }

    if (!sessionId || !replyText) continue;

    const existing = await sql<{ id: string }>(
      "select id from chat_messages where telegram_message_id = $1 limit 1",
      [msg.message_id],
    );
    if (existing.length > 0) continue;

    const humanName =
      [msg.from?.first_name, msg.from?.last_name]
        .filter((part): part is string => Boolean(part && part.trim()))
        .join(" ")
        .trim() || "Support Specialist";

    await sql(
      `insert into chat_messages (session_id, sender, sender_name, body, telegram_message_id)
       values ($1, 'support', $2, $3, $4)`,
      [sessionId, humanName.slice(0, 80), replyText.slice(0, 2000), msg.message_id],
    );
    await sql("update chat_sessions set updated_at = now() where id = $1", [
      sessionId,
    ]);
  }

  if (maxUpdateId > lastUpdateId) {
    await sql(
      "update telegram_sync_state set last_update_id = $1 where id = 1 and last_update_id < $1",
      [maxUpdateId],
    );
  }
}
