import crypto from "node:crypto";

export const CHAT_COOKIE_NAME = "dcs_chat_session";
export const CLIENT_COOKIE_NAME = "dcs_client_session";

export function verifySameOriginWrite(req: Request): boolean {
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  if (
    req.method !== "GET" &&
    req.method !== "HEAD" &&
    !contentType.startsWith("application/json") &&
    !contentType.startsWith("multipart/form-data")
  ) {
    return false;
  }

  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite !== null) {
    return fetchSite === "same-origin" || fetchSite === "none";
  }

  // Browsers send Sec-Fetch-Site for page fetches. If it is absent, only allow
  // local development Origins — never any arbitrary https Origin.
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") {
    return false;
  }

  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    );
  } catch {
    return false;
  }
}

export function getRequestIpHash(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const raw =
    forwarded?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown";
  return hashToken(raw.slice(0, 128));
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function generateSessionId(): string {
  return crypto.randomUUID();
}

export function generateShortCode(): string {
  return crypto.randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
