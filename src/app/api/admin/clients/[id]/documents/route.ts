import { NextRequest, NextResponse } from "next/server";
import {
  canStaffAccessClient,
  isStaffAuthenticated,
} from "@/lib/admin-auth";
import { sql } from "@/lib/db";

interface DocumentMetaRow {
  id: string;
  doc_type: "government_id" | "additional";
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string | Date;
}

interface ClientStatusRow {
  id: string;
  verification_status: string;
  created_at: string | Date;
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!isStaffAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const clients = await sql<ClientStatusRow>(
    "select id, verification_status, created_at from clients where id = $1 limit 1",
    [id],
  );
  if (!clients[0] || !canStaffAccessClient(req, clients[0].created_at)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const rows = await sql<DocumentMetaRow>(
    `select id, doc_type, file_name, mime_type, file_size, created_at
     from client_documents
     where client_id = $1
     order by created_at desc`,
    [id],
  );

  return NextResponse.json({
    verificationStatus:
      clients[0].verification_status === "pending" ||
      clients[0].verification_status === "verified"
        ? clients[0].verification_status
        : "unverified",
    documents: rows.map((row) => ({
      id: row.id,
      docType: row.doc_type,
      fileName: row.file_name,
      mimeType: row.mime_type,
      fileSize: Number(row.file_size),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    })),
  });
}
