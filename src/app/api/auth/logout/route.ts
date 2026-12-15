import { NextRequest, NextResponse } from "next/server";
import { deleteClientSessionCookie } from "@/lib/client-auth";
import { verifySameOriginWrite } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }

  const res = NextResponse.json({ ok: true });
  await deleteClientSessionCookie(req, res);
  return res;
}
