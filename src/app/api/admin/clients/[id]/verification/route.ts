import { NextRequest, NextResponse } from "next/server";
import {
  canStaffAccessClient,
  isStaffAuthenticated,
} from "@/lib/admin-auth";
import { sql } from "@/lib/db";
import { verifySameOriginWrite } from "@/lib/security";

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }
  if (!isStaffAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const existing = await sql<{ id: string; created_at: string | Date }>(
    "select id, created_at from clients where id = $1 limit 1",
    [id],
  );
  if (!existing[0] || !canStaffAccessClient(req, existing[0].created_at)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const payload = (await req.json().catch(() => null)) as {
    status?: unknown;
  } | null;
  const status =
    payload?.status === "verified" ||
    payload?.status === "pending" ||
    payload?.status === "unverified"
      ? payload.status
      : null;

  if (!status) {
    return NextResponse.json(
      { error: "Status must be verified, pending, or unverified." },
      { status: 400 },
    );
  }

  const updated = await sql<{ verification_status: string }>(
    `update clients
     set verification_status = $2, updated_at = now()
     where id = $1
     returning verification_status`,
    [id, status],
  );

  if (!updated[0]) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    verificationStatus: updated[0].verification_status,
  });
}
