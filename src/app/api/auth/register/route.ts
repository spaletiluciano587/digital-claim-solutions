import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { createClientSessionCookie, mapClientRow } from "@/lib/client-auth";
import {
  generateSessionId,
  hashPassword,
  hashToken,
  verifySameOriginWrite,
} from "@/lib/security";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }

  const payload = (await req.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
  } | null;

  if (
    !payload ||
    typeof payload.email !== "string" ||
    typeof payload.password !== "string"
  ) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }

  const email = payload.email.trim().toLowerCase();
  const password = payload.password;

  if (!EMAIL_RE.test(email) || email.length > 160) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters long." },
      { status: 400 },
    );
  }

  const recentGlobal = await sql<{ count: string | number }>(
    `select count(*)::int as count
     from auth_attempts
     where action = 'register'
       and created_at > now() - interval '15 minutes'`,
  );
  if (Number(recentGlobal[0]?.count ?? 0) >= 60) {
    return NextResponse.json(
      { error: "Too many sign-up attempts right now. Please try again shortly." },
      { status: 429 },
    );
  }

  const emailHash = hashToken(email);
  await sql(
    "insert into auth_attempts (email_hash, action) values ($1, 'register')",
    [emailHash],
  );

  const existing = await sql<{ id: string }>(
    "select id from clients where email = $1 limit 1",
    [email],
  );
  if (existing.length > 0) {
    return NextResponse.json(
      { error: "An account with this email already exists. Please sign in instead." },
      { status: 409 },
    );
  }

  const clientId = generateSessionId();
  const passwordHash = hashPassword(password);

  const inserted = await sql<{
    id: string;
    email: string;
    first_name: string;
    middle_name: string;
    last_name: string;
    phone: string;
    country: string;
    age: number | null;
    profile_completed: boolean;
  }>(
    `insert into clients (id, email, password_hash, profile_completed)
     values ($1, $2, $3, false)
     returning id, email, first_name, middle_name, last_name, phone, country, age, profile_completed`,
    [clientId, email, passwordHash],
  );

  const client = mapClientRow(inserted[0]);
  const res = NextResponse.json({ ok: true, client }, { status: 201 });
  await createClientSessionCookie(req, res, client.id);
  return res;
}
