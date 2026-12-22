import { NextRequest, NextResponse } from "next/server";
import {
  attachAdminSessionCookie,
  clearAdminSessionCookie,
  createStaffSessionValue,
  getStaffRole,
  isAdminPasswordConfigured,
  isManagerPasswordConfigured,
  isStaffAuthenticated,
  isStaffPasswordConfigured,
  resolveStaffRoleFromPassword,
} from "@/lib/admin-auth";
import { getRequestIpHash, hashToken, verifySameOriginWrite } from "@/lib/security";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  const role = getStaffRole(req);
  return NextResponse.json({
    configured: isStaffPasswordConfigured(),
    adminConfigured: isAdminPasswordConfigured(),
    managerConfigured: isManagerPasswordConfigured(),
    authenticated: isStaffAuthenticated(req),
    role,
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }

  if (!isStaffPasswordConfigured()) {
    return NextResponse.json(
      { error: "Staff access is not configured yet." },
      { status: 503 },
    );
  }

  const payload = (await req.json().catch(() => null)) as {
    password?: unknown;
  } | null;
  if (!payload || typeof payload.password !== "string") {
    return NextResponse.json(
      { error: "Password is required." },
      { status: 400 },
    );
  }

  const password = payload.password;
  if (password.length < 1 || password.length > 128) {
    return NextResponse.json(
      { error: "Invalid staff password." },
      { status: 401 },
    );
  }

  const ipHash = getRequestIpHash(req);
  const recent = await sql<{ count: string | number }>(
    `select count(*)::int as count
     from auth_attempts
     where action = 'login'
       and email_hash = $1
       and created_at > now() - interval '15 minutes'`,
    [hashToken(`admin:${ipHash}`)],
  );
  if (Number(recent[0]?.count ?? 0) >= 12) {
    return NextResponse.json(
      { error: "Too many unlock attempts. Wait a few minutes and try again." },
      { status: 429 },
    );
  }

  await sql(
    "insert into auth_attempts (email_hash, action, ip_hash) values ($1, 'login', $2)",
    [hashToken(`admin:${ipHash}`), ipHash],
  );

  const role = await resolveStaffRoleFromPassword(password);
  if (!role) {
    return NextResponse.json(
      { error: "Invalid staff password." },
      { status: 401 },
    );
  }

  const sessionValue = createStaffSessionValue(role);
  if (!sessionValue) {
    return NextResponse.json(
      { error: "Staff access is not configured yet." },
      { status: 503 },
    );
  }

  const res = NextResponse.json({
    ok: true,
    authenticated: true,
    role,
  });
  attachAdminSessionCookie(req, res, sessionValue);
  return res;
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }
  const res = NextResponse.json({
    ok: true,
    authenticated: false,
    role: null,
  });
  clearAdminSessionCookie(req, res);
  return res;
}
