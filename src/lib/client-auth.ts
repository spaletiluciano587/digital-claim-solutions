import { NextRequest, NextResponse } from "next/server";
import {
  mapCaseDetailsRow,
  normalizeSignupIntent,
  type CaseDetails,
  type SignupIntent,
} from "@/lib/case-details";
import { sql } from "@/lib/db";
import {
  CLIENT_COOKIE_NAME,
  generateSessionId,
  generateSessionToken,
  hashToken,
} from "@/lib/security";

export interface ClientProfile {
  id: string;
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  phone: string;
  country: string;
  age: number | null;
  profileCompleted: boolean;
  verificationStatus: "unverified" | "pending" | "verified";
  signupIntent: SignupIntent;
  caseDetailsCompleted: boolean;
  caseDetails: CaseDetails;
}

interface ClientDbRow {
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
  signup_intent?: string | null;
  case_details_completed?: boolean | null;
  case_amount_lost?: string | null;
  case_approximate_dates?: string | null;
  case_company_names?: string | null;
  case_person_names?: string | null;
  case_bank_names?: string | null;
  case_crypto_exchanges?: string | null;
}

export function formatFullName(parts: {
  firstName: string;
  middleName: string;
  lastName: string;
}): string {
  return [parts.firstName, parts.middleName, parts.lastName]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ");
}

export function mapClientRow(row: ClientDbRow): ClientProfile {
  const firstName = row.first_name ?? "";
  const middleName = row.middle_name ?? "";
  const lastName = row.last_name ?? "";
  const status = (row.verification_status ?? "unverified").trim();
  const verificationStatus =
    status === "pending" || status === "verified" ? status : "unverified";
  const signupIntent = normalizeSignupIntent(row.signup_intent);
  return {
    id: row.id,
    email: row.email,
    firstName,
    middleName,
    lastName,
    fullName: formatFullName({ firstName, middleName, lastName }),
    phone: row.phone ?? "",
    country: row.country ?? "",
    age: row.age === null || row.age === undefined ? null : Number(row.age),
    profileCompleted: Boolean(row.profile_completed),
    verificationStatus,
    signupIntent,
    caseDetailsCompleted:
      signupIntent === "case"
        ? Boolean(row.case_details_completed)
        : true,
    caseDetails: mapCaseDetailsRow(row),
  };
}

export async function getAuthenticatedClient(
  req: NextRequest,
): Promise<ClientProfile | null> {
  const token = req.cookies.get(CLIENT_COOKIE_NAME)?.value?.trim();
  if (!token || token.length < 32 || token.length > 128) {
    return null;
  }

  const rows = await sql<ClientDbRow>(
    `select c.id, c.email, c.first_name, c.middle_name, c.last_name,
            c.phone, c.country, c.age, c.profile_completed, c.verification_status,
            c.signup_intent, c.case_details_completed,
            c.case_amount_lost, c.case_approximate_dates, c.case_company_names,
            c.case_person_names, c.case_bank_names, c.case_crypto_exchanges
     from client_sessions s
     join clients c on c.id = s.client_id
     where s.token_hash = $1
       and s.expires_at > now()
     limit 1`,
    [hashToken(token)],
  );

  if (rows.length === 0) return null;
  return mapClientRow(rows[0]);
}

export async function createClientSessionCookie(
  req: NextRequest,
  res: NextResponse,
  clientId: string,
): Promise<void> {
  const sessionId = generateSessionId();
  const token = generateSessionToken();
  await sql(
    `insert into client_sessions (id, client_id, token_hash, expires_at)
     values ($1, $2, $3, now() + interval '30 days')`,
    [sessionId, clientId, hashToken(token)],
  );

  const isSecure =
    req.nextUrl.protocol === "https:" ||
    Boolean(process.env.CURSOR_APP_ID?.trim());

  res.cookies.set(CLIENT_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function deleteClientSessionCookie(
  req: NextRequest,
  res: NextResponse,
): Promise<void> {
  const token = req.cookies.get(CLIENT_COOKIE_NAME)?.value?.trim();
  if (token && token.length >= 32 && token.length <= 128) {
    await sql("delete from client_sessions where token_hash = $1", [
      hashToken(token),
    ]);
  }
  res.cookies.set(CLIENT_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
