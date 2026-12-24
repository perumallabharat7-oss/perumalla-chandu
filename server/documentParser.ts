import path from "node:path";
import mammoth from "mammoth";

export interface ParsedDocument {
  label: string;
  sourceType: "pdf" | "docx" | "text";
  textContent?: string;
  pdfBase64?: string;
}

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md"]);

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "document");
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "document";
}

function cleanText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

export async function parseUploadedFile(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}): Promise<ParsedDocument> {
  const safeName = sanitizeFilename(file.originalname);
  const ext = path.extname(safeName).toLowerCase();

  if (ext === ".doc") {
    throw new Error(
      `"${safeName}" uses the legacy .doc binary format. Please convert it to .docx, .pdf, or plain text.`
    );
  }

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `"${safeName}" has an unsupported file type (${ext || "unknown"}). Supported formats are PDF, DOCX, TXT, and MD.`
    );
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw new Error(`"${safeName}" is empty.`);
  }

  if (ext === ".pdf") {
    const header = file.buffer.subarray(0, 5).toString("ascii");
    if (!header.startsWith("%PDF-")) {
      throw new Error(`"${safeName}" does not appear to be a valid PDF file.`);
    }
    return {
      label: safeName,
      sourceType: "pdf",
      pdfBase64: file.buffer.toString("base64"),
    };
  }

  if (ext === ".docx") {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const text = cleanText(result.value || "");
      if (text.length < 20) {
        throw new Error(
          `"${safeName}" contains little or no readable text. It may be scanned or image-based; please upload a PDF instead.`
        );
      }
      return {
        label: safeName,
        sourceType: "docx",
        textContent: text,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("contains little or no readable text")) {
        throw err;
      }
      throw new Error(
        `Could not read DOCX file "${safeName}". Please confirm it is not password-protected or corrupted.`
      );
    }
  }

  const text = cleanText(file.buffer.toString("utf8"));
  if (text.length < 20) {
    throw new Error(`"${safeName}" contains insufficient text to screen.`);
  }
  return {
    label: safeName,
    sourceType: "text",
    textContent: text,
  };
}

export function buildTextDocument(label: string, rawText: string): ParsedDocument {
  const safeLabel = sanitizeFilename(label);
  const text = cleanText(rawText);
  return {
    label: safeLabel,
    sourceType: "text",
    textContent: text,
  };
}
