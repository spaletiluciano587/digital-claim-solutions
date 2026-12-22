import crypto from "node:crypto";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";

const scryptAsync = promisify(crypto.scrypt);

export const ADMIN_COOKIE_NAME = "dcs_admin_session";
export type StaffRole = "admin" | "manager";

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

function getManagerPassword(): string {
  const configured = process.env.MANAGER_PASSWORD?.trim() ?? "";
  if (configured) return configured;
  // Local/preview fallback only — published apps should set MANAGER_PASSWORD.
  if (!(process.env.CURSOR_APP_ID?.trim() ?? "")) {
    return "local-manager";
  }
  return "";
}

function passwordForRole(role: StaffRole): string {
  return role === "admin" ? getAdminPassword() : getManagerPassword();
}

export function isAdminPasswordConfigured(): boolean {
  return getAdminPassword().length > 0;
}

export function isManagerPasswordConfigured(): boolean {
  return getManagerPassword().length > 0;
}

export function isStaffPasswordConfigured(): boolean {
  return isAdminPasswordConfigured() || isManagerPasswordConfigured();
}

async function scryptMatch(
  password: string,
  secret: string,
  saltSeed: string,
): Promise<boolean> {
  if (!secret || !password) return false;
  const salt = crypto
    .createHash("sha256")
    .update(saltSeed)
    .digest("hex")
    .slice(0, 32);
  const a = (await scryptAsync(password, salt, 64)) as Buffer;
  const b = (await scryptAsync(secret, salt, 64)) as Buffer;
  return crypto.timingSafeEqual(a, b);
}

export async function verifyAdminPassword(password: string): Promise<boolean> {
  return scryptMatch(password, getAdminPassword(), "dcs-admin-password-v1");
}

export async function verifyManagerPassword(
  password: string,
): Promise<boolean> {
  return scryptMatch(password, getManagerPassword(), "dcs-manager-password-v1");
}

/** Resolve which staff role the password unlocks. Admin wins if both match. */
export async function resolveStaffRoleFromPassword(
  password: string,
): Promise<StaffRole | null> {
  if (!password) return null;
  const adminOk = await verifyAdminPassword(password);
  if (adminOk) return "admin";
  const managerOk = await verifyManagerPassword(password);
  if (managerOk) return "manager";
  return null;
}

function signStaffSession(
  role: StaffRole,
  expiresAt: number,
  secret: string,
): string {
  const payload = `${role}.${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`dcs-staff:${payload}`)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function createStaffSessionValue(role: StaffRole): string | null {
  const secret = passwordForRole(role);
  if (!secret) return null;
  return signStaffSession(role, Date.now() + SESSION_TTL_MS, secret);
}

/** @deprecated Prefer createStaffSessionValue("admin") */
export function createAdminSessionValue(): string | null {
  return createStaffSessionValue("admin");
}

function parseStaffSession(
  value: string | undefined,
): { role: StaffRole; expiresAt: number; sig: string } | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length === 3) {
    const [roleRaw, expiresRaw, sig] = parts;
    if (roleRaw !== "admin" && roleRaw !== "manager") return null;
    if (!expiresRaw || !sig) return null;
    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt)) return null;
    return { role: roleRaw, expiresAt, sig };
  }

  // Legacy admin sessions: expiresAt.sig (treat as admin).
  if (parts.length === 2) {
    const [expiresRaw, sig] = parts;
    if (!expiresRaw || !sig) return null;
    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt)) return null;
    return { role: "admin", expiresAt, sig };
  }

  return null;
}

function expectedSignature(
  role: StaffRole,
  expiresAt: number,
  secret: string,
  legacy: boolean,
): string {
  if (legacy) {
    return crypto
      .createHmac("sha256", secret)
      .update(`dcs-admin:${expiresAt}`)
      .digest("hex");
  }
  return crypto
    .createHmac("sha256", secret)
    .update(`dcs-staff:${role}.${expiresAt}`)
    .digest("hex");
}

export function getStaffSession(
  req: NextRequest,
): { role: StaffRole; expiresAt: number } | null {
  const raw = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const parsed = parseStaffSession(raw);
  if (!parsed) return null;
  if (Date.now() > parsed.expiresAt) return null;

  const secret = passwordForRole(parsed.role);
  if (!secret) return null;

  const legacy = Boolean(raw && raw.split(".").length === 2);
  // Legacy cookies only exist for admin.
  if (legacy && parsed.role !== "admin") return null;

  const expected = expectedSignature(
    parsed.role,
    parsed.expiresAt,
    secret,
    legacy,
  );
  const a = Buffer.from(parsed.sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;

  return { role: parsed.role, expiresAt: parsed.expiresAt };
}

export function getStaffRole(req: NextRequest): StaffRole | null {
  return getStaffSession(req)?.role ?? null;
}

/** Admin or manager may access staff tools. */
export function isStaffAuthenticated(req: NextRequest): boolean {
  return getStaffSession(req) !== null;
}

/** Full admin only (file downloads / Excel export). */
export function isAdminAuthenticated(req: NextRequest): boolean {
  return getStaffRole(req) === "admin";
}

export function isManagerAuthenticated(req: NextRequest): boolean {
  return getStaffRole(req) === "manager";
}

/** Managers may only work with clients registered within this window. */
export const MANAGER_CLIENT_WINDOW_HOURS = 12;

export function isWithinManagerClientWindow(
  createdAt: string | Date | null | undefined,
): boolean {
  if (!createdAt) return false;
  const created =
    createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(created.getTime())) return false;
  const ageMs = Date.now() - created.getTime();
  return ageMs >= 0 && ageMs <= MANAGER_CLIENT_WINDOW_HOURS * 60 * 60 * 1000;
}

/** Returns true when this staff session may access the given client record. */
export function canStaffAccessClient(
  req: NextRequest,
  createdAt: string | Date | null | undefined,
): boolean {
  const role = getStaffRole(req);
  if (role === "admin") return true;
  if (role === "manager") return isWithinManagerClientWindow(createdAt);
  return false;
}

export function verifyAdminSessionValue(value: string | undefined): boolean {
  if (!value) return false;
  // Reconstruct a minimal request-like check via cookie parsing helpers.
  const parsed = parseStaffSession(value);
  if (!parsed || Date.now() > parsed.expiresAt) return false;
  const secret = passwordForRole(parsed.role);
  if (!secret) return false;
  const legacy = value.split(".").length === 2;
  if (legacy && parsed.role !== "admin") return false;
  const expected = expectedSignature(
    parsed.role,
    parsed.expiresAt,
    secret,
    legacy,
  );
  const a = Buffer.from(parsed.sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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
