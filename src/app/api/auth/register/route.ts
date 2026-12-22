import { NextRequest, NextResponse } from "next/server";
import { normalizeSignupIntent } from "@/lib/case-details";
import { sql } from "@/lib/db";
import { scheduleMaintenance } from "@/lib/maintenance";
import { createClientSessionCookie, mapClientRow } from "@/lib/client-auth";
import {
  generateSessionId,
  getRequestIpHash,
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
    intent?: unknown;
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

  const emailHash = hashToken(email);
  const ipHash = getRequestIpHash(req);

  const recentForEmail = await sql<{ count: string | number }>(
    `select count(*)::int as count
     from auth_attempts
     where action = 'register'
       and email_hash = $1
       and created_at > now() - interval '15 minutes'`,
    [emailHash],
  );
  if (Number(recentForEmail[0]?.count ?? 0) >= 5) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please try again shortly." },
      { status: 429 },
    );
  }

  const recentForIp = await sql<{ count: string | number }>(
    `select count(*)::int as count
     from auth_attempts
     where action = 'register'
       and ip_hash = $1
       and created_at > now() - interval '15 minutes'`,
    [ipHash],
  );
  if (Number(recentForIp[0]?.count ?? 0) >= 10) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please try again shortly." },
      { status: 429 },
    );
  }

  await sql(
    "insert into auth_attempts (email_hash, action, ip_hash) values ($1, 'register', $2)",
    [emailHash, ipHash],
  );

  const existing = await sql<{ id: string }>(
    "select id from clients where email = $1 limit 1",
    [email],
  );
  if (existing.length > 0) {
    return NextResponse.json(
      { error: "Could not complete registration. Please try again." },
      { status: 400 },
    );
  }

  scheduleMaintenance();

  const clientId = generateSessionId();
  const passwordHash = await hashPassword(password);
  const signupIntent = normalizeSignupIntent(payload.intent);
  const caseDetailsCompleted = signupIntent !== "case";

  const inserted: Array<{
    id: string;
    email: string;
    first_name: string;
    middle_name: string;
    last_name: string;
    phone: string;
    country: string;
    age: number | null;
    profile_completed: boolean;
    verification_status?: string | null;
    signup_intent: string;
    case_details_completed: boolean;
    case_amount_lost?: string | null;
    case_approximate_dates?: string | null;
    case_company_names?: string | null;
    case_person_names?: string | null;
    case_bank_names?: string | null;
    case_crypto_exchanges?: string | null;
  }> = await sql<{
    id: string;
    email: string;
    first_name: string;
    middle_name: string;
    last_name: string;
    phone: string;
    country: string;
    age: number | null;
    profile_completed: boolean;
    verification_status?: string | null;
    signup_intent: string;
    case_details_completed: boolean;
    case_amount_lost?: string | null;
    case_approximate_dates?: string | null;
    case_company_names?: string | null;
    case_person_names?: string | null;
    case_bank_names?: string | null;
    case_crypto_exchanges?: string | null;
  }>(
    `insert into clients (
       id, email, password_hash, profile_completed,
       signup_intent, case_details_completed
     )
     values ($1, $2, $3, false, $4, $5)
     returning id, email, first_name, middle_name, last_name, phone, country, age,
               profile_completed, verification_status, signup_intent, case_details_completed,
               case_amount_lost, case_approximate_dates, case_company_names,
               case_person_names, case_bank_names, case_crypto_exchanges`,
    [clientId, email, passwordHash, signupIntent, caseDetailsCompleted],
  ).catch((error: unknown) => {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "23505") return [];
    throw error;
  });

  if (inserted.length === 0) {
    return NextResponse.json(
      { error: "Could not complete registration. Please try again." },
      { status: 400 },
    );
  }

  const client = mapClientRow(inserted[0]);
  const res = NextResponse.json({ ok: true, client }, { status: 201 });
  await createClientSessionCookie(req, res, client.id);
  return res;
}
