import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClient } from "@/lib/client-auth";
import { sql } from "@/lib/db";

interface DocumentRow {
  id: string;
  file_name: string;
  mime_type: string;
  content: Buffer;
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const rows = await sql<DocumentRow>(
    `select id, file_name, mime_type, content
     from client_documents
     where id = $1 and client_id = $2
     limit 1`,
    [id, client.id],
  );
  const doc = rows[0];
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(doc.content), {
    headers: {
      "Content-Type": doc.mime_type || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${doc.file_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
