import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "dcs_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

function getAdminPassword(): string {
  const configured = process.env.ADMIN_PASSWORD?.trim() ?? "";
  if (configured) return configured;
  // Local/preview fallback only — published apps should set ADMIN_PASSWORD.
  if (!(process.env.CURSOR_APP_ID?.trim() ?? "")) {
    return "local-admin";
  }
  return "";
}

export function isAdminPasswordConfigured(): boolean {
  return getAdminPassword().length > 0;
}

function signAdminSession(expiresAt: number, secret: string): string {
  const payload = String(expiresAt);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`dcs-admin:${payload}`)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function createAdminSessionValue(): string | null {
  const secret = getAdminPassword();
  if (!secret) return null;
  return signAdminSession(Date.now() + SESSION_TTL_MS, secret);
}

export function verifyAdminSessionValue(value: string | undefined): boolean {
  const secret = getAdminPassword();
  if (!secret || !value) return false;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return false;
  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`dcs-admin:${payload}`)
    .digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyAdminPassword(password: string): boolean {
  const secret = getAdminPassword();
  if (!secret || !password) return false;
  // Slow hash so online guessing against the public unlock form is expensive.
  const salt = crypto
    .createHash("sha256")
    .update("dcs-admin-password-v1")
    .digest("hex")
    .slice(0, 32);
  const a = crypto.scryptSync(password, salt, 64);
  const b = crypto.scryptSync(secret, salt, 64);
  return crypto.timingSafeEqual(a, b);
}

export function isAdminAuthenticated(req: NextRequest): boolean {
  return verifyAdminSessionValue(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
}

export function attachAdminSessionCookie(
  req: NextRequest,
  res: NextResponse,
  sessionValue: string,
): void {
  const isSecure =
    req.nextUrl.protocol === "https:" ||
    Boolean(process.env.CURSOR_APP_ID?.trim());
  res.cookies.set(ADMIN_COOKIE_NAME, sessionValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearAdminSessionCookie(
  req: NextRequest,
  res: NextResponse,
): void {
  const isSecure =
    req.nextUrl.protocol === "https:" ||
    Boolean(process.env.CURSOR_APP_ID?.trim());
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: 0,
  });
}
