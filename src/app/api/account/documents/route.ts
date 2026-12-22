import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedClient } from "@/lib/client-auth";
import {
  isAllowedDocument,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS_PER_CLIENT,
  sanitizeFileName,
  type DocumentType,
} from "@/lib/documents";
import { sql } from "@/lib/db";
import { generateSessionId, verifySameOriginWrite } from "@/lib/security";

interface DocumentMetaRow {
  id: string;
  doc_type: DocumentType;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string | Date;
}

export async function GET(req: NextRequest) {
  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const rows = await sql<DocumentMetaRow>(
    `select id, doc_type, file_name, mime_type, file_size, created_at
     from client_documents
     where client_id = $1
     order by created_at desc`,
    [client.id],
  );

  return NextResponse.json({
    verificationStatus: client.verificationStatus,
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
      { error: "Please sign in to upload documents." },
      { status: 401 },
    );
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const docTypeRaw = String(form.get("docType") ?? "");
  const docType: DocumentType | null =
    docTypeRaw === "government_id" || docTypeRaw === "additional"
      ? docTypeRaw
      : null;
  const file = form.get("file");

  if (!docType || !(file instanceof File)) {
    return NextResponse.json(
      { error: "Document type and file are required." },
      { status: 400 },
    );
  }

  if (file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 10 MB." },
      { status: 400 },
    );
  }

  const fileName = sanitizeFileName(file.name || "document");
  const mimeType = file.type || "application/octet-stream";
  if (!isAllowedDocument(docType, mimeType, fileName)) {
    return NextResponse.json(
      {
        error:
          docType === "government_id"
            ? "Upload a PDF or image of a government-issued ID."
            : "That file type is not supported.",
      },
      { status: 400 },
    );
  }

  const existing = await sql<{ count: string | number }>(
    `select count(*)::int as count
     from client_documents
     where client_id = $1`,
    [client.id],
  );
  if (Number(existing[0]?.count ?? 0) >= MAX_DOCUMENTS_PER_CLIENT) {
    return NextResponse.json(
      {
        error: `You can upload up to ${MAX_DOCUMENTS_PER_CLIENT} documents.`,
      },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const id = generateSessionId();

  await sql(
    `insert into client_documents
      (id, client_id, doc_type, file_name, mime_type, file_size, content)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, client.id, docType, fileName, mimeType, buffer.length, buffer],
  );

  if (docType === "government_id" && client.verificationStatus !== "verified") {
    await sql(
      `update clients
       set verification_status = 'pending', updated_at = now()
       where id = $1`,
      [client.id],
    );
  }

  return NextResponse.json(
    {
      ok: true,
      document: {
        id,
        docType,
        fileName,
        mimeType,
        fileSize: buffer.length,
      },
      verificationStatus:
        docType === "government_id" && client.verificationStatus !== "verified"
          ? "pending"
          : client.verificationStatus,
    },
    { status: 201 },
  );
}
