import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import {
  CHAT_COOKIE_NAME,
  generateSessionId,
  generateSessionToken,
  generateShortCode,
  getRequestIpHash,
  hashToken,
  verifySameOriginWrite,
} from "@/lib/security";
import { getAuthenticatedClient } from "@/lib/client-auth";
import {
  forwardVisitorMessageToTelegram,
  isTelegramConfigured,
  syncTelegramReplies,
} from "@/lib/telegram";

interface SessionRow {
  id: string;
  short_code: string;
  source_page: string;
}

interface MessageRow {
  id: number | string;
  sender: "visitor" | "support";
  sender_name: string;
  body: string;
  created_at: string;
}

async function getSessionByCookie(
  req: NextRequest,
): Promise<SessionRow | null> {
  const token = req.cookies.get(CHAT_COOKIE_NAME)?.value?.trim();
  if (!token || token.length < 32 || token.length > 128) {
    return null;
  }
  const rows = await sql<SessionRow>(
    `select id, short_code, source_page
     from chat_sessions
     where token_hash = $1
     limit 1`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function GET(req: NextRequest) {
  const telegramConnected = isTelegramConfigured();
  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json({
      authenticated: false,
      session: null,
      messages: [],
      telegramConnected,
    });
  }

  const session = await getSessionByCookie(req);

  if (!session) {
    return NextResponse.json({
      authenticated: true,
      session: null,
      messages: [],
      telegramConnected,
    });
  }

  if (telegramConnected) {
    await syncTelegramReplies().catch(() => undefined);
  }

  const messages = await sql<MessageRow>(
    `select id, sender, sender_name, body, created_at
     from chat_messages
     where session_id = $1
     order by id asc
     limit 200`,
    [session.id],
  );

  return NextResponse.json({
    authenticated: true,
    session: {
      shortCode: session.short_code,
      sourcePage: session.source_page,
    },
    messages: messages.map((m) => ({
      id: Number(m.id),
      sender: m.sender,
      senderName: m.sender_name,
      body: m.body,
      createdAt: m.created_at,
    })),
    telegramConnected,
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }

  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json(
      {
        error:
          "Please sign in to your account to send a message to live support.",
      },
      { status: 401 },
    );
  }

  const payload = (await req.json().catch(() => null)) as {
    body?: unknown;
    sourcePage?: unknown;
  } | null;

  if (!payload || typeof payload.body !== "string") {
    return NextResponse.json(
      { error: "Message text is required." },
      { status: 400 },
    );
  }

  const body = payload.body.trim();
  if (body.length === 0 || body.length > 1000) {
    return NextResponse.json(
      { error: "Message must be between 1 and 1,000 characters." },
      { status: 400 },
    );
  }

  const sourcePage = payload.sourcePage === "account" ? "account" : "home";

  let session = await getSessionByCookie(req);
  let newCookieToken: string | null = null;

  if (!session) {
    const ipHash = getRequestIpHash(req);
    const recentForIp = await sql<{ count: string | number }>(
      `select count(*)::int as count
       from auth_attempts
       where action = 'chat_session'
         and ip_hash = $1
         and created_at > now() - interval '10 minutes'`,
      [ipHash],
    );
    if (Number(recentForIp[0]?.count ?? 0) >= 8) {
      return NextResponse.json(
        { error: "Too many chat sessions started. Please try again in a moment." },
        { status: 429 },
      );
    }

    const recentSessions = await sql<{ count: string | number }>(
      `select count(*)::int as count
       from chat_sessions
       where created_at > now() - interval '1 minute'`,
    );
    if (Number(recentSessions[0]?.count ?? 0) >= 180) {
      return NextResponse.json(
        { error: "Too many chat sessions started. Please try again in a moment." },
        { status: 429 },
      );
    }

    await sql(
      "insert into auth_attempts (email_hash, action, ip_hash) values ($1, 'chat_session', $2)",
      [hashToken(`chat:${ipHash}`), ipHash],
    );

    const id = generateSessionId();
    const shortCode = generateShortCode();
    const token = generateSessionToken();

    const visitorName = client.fullName.trim() || client.email;
    const inserted = await sql<SessionRow>(
      `insert into chat_sessions (id, short_code, token_hash, visitor_name, visitor_email, source_page)
       values ($1, $2, $3, $4, $5, $6)
       returning id, short_code, source_page`,
      [id, shortCode, hashToken(token), visitorName, client.email, sourcePage],
    );
    session = inserted[0];
    newCookieToken = token;
  } else {
    const visitorName = client.fullName.trim() || client.email;
    await sql(
      `update chat_sessions
       set source_page = $2, visitor_name = $3, visitor_email = $4, updated_at = now()
       where id = $1`,
      [session.id, sourcePage, visitorName, client.email],
    );
    session = {
      ...session,
      source_page: sourcePage,
    };
  }

  const rateRows = await sql<{
    recent_count: string | number;
    total_count: string | number;
  }>(
    `select
       count(*) filter (where sender = 'visitor' and created_at > now() - interval '5 minutes')::int as recent_count,
       count(*)::int as total_count
     from chat_messages
     where session_id = $1`,
    [session.id],
  );

  if (Number(rateRows[0]?.recent_count ?? 0) >= 20) {
    return NextResponse.json(
      { error: "Please wait a moment before sending more messages." },
      { status: 429 },
    );
  }
  if (Number(rateRows[0]?.total_count ?? 0) >= 200) {
    return NextResponse.json(
      { error: "This chat reached its message limit." },
      { status: 429 },
    );
  }

  const telegramConnected = isTelegramConfigured();
  const telegramForward = telegramConnected
    ? await forwardVisitorMessageToTelegram({
        shortCode: session.short_code,
        sourcePage: session.source_page,
        body,
      })
    : { messageId: null, error: null };
  const telegramMessageId = telegramForward.messageId;

  const insertedMessages = await sql<MessageRow>(
    `insert into chat_messages (session_id, sender, sender_name, body, telegram_message_id)
     values ($1, 'visitor', 'You', $2, $3)
     returning id, sender, sender_name, body, created_at`,
    [session.id, body, telegramMessageId],
  );

  const message = insertedMessages[0];

  const response = NextResponse.json({
    ok: true,
    telegramConnected,
    forwardedToTelegram: telegramMessageId !== null,
    telegramError: telegramForward.error,
    session: {
      shortCode: session.short_code,
      sourcePage: session.source_page,
    },
    message: {
      id: Number(message.id),
      sender: message.sender,
      senderName: message.sender_name,
      body: message.body,
      createdAt: message.created_at,
    },
  });

  if (newCookieToken) {
    const isSecure =
      req.nextUrl.protocol === "https:" ||
      Boolean(process.env.CURSOR_APP_ID?.trim());
    response.cookies.set(CHAT_COOKIE_NAME, newCookieToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return response;
}
