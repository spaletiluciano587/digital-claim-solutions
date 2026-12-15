import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { createClientSessionCookie, mapClientRow } from "@/lib/client-auth";
import {
  hashToken,
  verifyPassword,
  verifySameOriginWrite,
} from "@/lib/security";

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
  if (!email || !password || email.length > 160 || password.length > 128) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

  const emailHash = hashToken(email);
  const attempts = await sql<{ count: string | number }>(
    `select count(*)::int as count
     from auth_attempts
     where email_hash = $1
       and action = 'login'
       and created_at > now() - interval '15 minutes'`,
    [emailHash],
  );
  if (Number(attempts[0]?.count ?? 0) >= 12) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Wait a few minutes and try again." },
      { status: 429 },
    );
  }

  await sql(
    "insert into auth_attempts (email_hash, action) values ($1, 'login')",
    [emailHash],
  );

  const rows = await sql<{
    id: string;
    email: string;
    password_hash: string;
    first_name: string;
    middle_name: string;
    last_name: string;
    phone: string;
    country: string;
    age: number | null;
    profile_completed: boolean;
  }>(
    `select id, email, password_hash, first_name, middle_name, last_name,
            phone, country, age, profile_completed
     from clients
     where email = $1
     limit 1`,
    [email],
  );

  if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 },
    );
  }

  const client = mapClientRow(rows[0]);
  const res = NextResponse.json({ ok: true, client });
  await createClientSessionCookie(req, res, client.id);
  return res;
}
