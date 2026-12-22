export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_CLIENT = 20;

export const GOVERNMENT_ID_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export const ADDITIONAL_DOC_MIME_TYPES = new Set([
  ...GOVERNMENT_ID_MIME_TYPES,
  "image/gif",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel.sheet.macroEnabled.12",
]);

export type DocumentType = "government_id" | "additional";
export type VerificationStatus = "unverified" | "pending" | "verified";

export function isAllowedDocument(
  docType: DocumentType,
  mimeType: string,
  fileName: string,
): boolean {
  const mime = mimeType.toLowerCase().trim();
  const lowerName = fileName.toLowerCase();
  const allowed =
    docType === "government_id"
      ? GOVERNMENT_ID_MIME_TYPES
      : ADDITIONAL_DOC_MIME_TYPES;

  if (allowed.has(mime)) return true;

  // Some browsers send empty/odd MIME for Office files; fall back to extension.
  if (docType === "additional") {
    return (
      lowerName.endsWith(".pdf") ||
      lowerName.endsWith(".png") ||
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg") ||
      lowerName.endsWith(".webp") ||
      lowerName.endsWith(".gif") ||
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".csv") ||
      lowerName.endsWith(".xls") ||
      lowerName.endsWith(".xlsx") ||
      lowerName.endsWith(".doc") ||
      lowerName.endsWith(".docx")
    );
  }

  return (
    lowerName.endsWith(".pdf") ||
    lowerName.endsWith(".png") ||
    lowerName.endsWith(".jpg") ||
    lowerName.endsWith(".jpeg") ||
    lowerName.endsWith(".webp")
  );
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop()?.trim() || "document";
  return base.replace(/[^\w.\- ()[\]]+/g, "_").slice(0, 180);
}
