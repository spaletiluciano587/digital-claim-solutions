import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClient } from "@/lib/client-auth";
import { sql } from "@/lib/db";
import {
  hashPassword,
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

  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json(
      { error: "Please sign in to change your password." },
      { status: 401 },
    );
  }

  const payload = (await req.json().catch(() => null)) as {
    currentPassword?: unknown;
    newPassword?: unknown;
  } | null;

  if (
    !payload ||
    typeof payload.currentPassword !== "string" ||
    typeof payload.newPassword !== "string"
  ) {
    return NextResponse.json(
      { error: "Current and new passwords are required." },
      { status: 400 },
    );
  }

  const currentPassword = payload.currentPassword;
  const newPassword = payload.newPassword;
  if (newPassword.length < 8 || newPassword.length > 128) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters long." },
      { status: 400 },
    );
  }

  const rows = await sql<{ password_hash: string }>(
    "select password_hash from clients where id = $1 limit 1",
    [client.id],
  );
  const stored = rows[0]?.password_hash;
  if (!stored || !(await verifyPassword(currentPassword, stored))) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 401 },
    );
  }

  await sql(
    "update clients set password_hash = $2, updated_at = now() where id = $1",
    [client.id, await hashPassword(newPassword)],
  );

  return NextResponse.json({ ok: true });
}
