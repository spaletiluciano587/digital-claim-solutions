import crypto from "node:crypto";

export const CHAT_COOKIE_NAME = "dcs_chat_session";

export function verifySameOriginWrite(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite !== null) {
    return fetchSite === "same-origin" || fetchSite === "none";
  }
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") {
    return false;
  }
  return true;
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
