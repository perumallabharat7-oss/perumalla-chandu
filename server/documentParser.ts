import crypto from "node:crypto";
import path from "node:path";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export interface ParsedUploadedFile {
  originalFilename: string;
  mimeType: string;
  fileExtension: "pdf" | "docx" | "txt" | "md";
  fileSizeBytes: number;
  sha256Hash: string;
  extractedText: string;
  buffer: Buffer;
}

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".txt", ".md"]);

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "document.txt");
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "document.txt";
}

function cleanText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

export async function extractTextFromFile(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}): Promise<ParsedUploadedFile> {
  const safeName = sanitizeFilename(file.originalname);
  const ext = path.extname(safeName).toLowerCase();

  if (ext === ".doc") {
    throw new Error(
      `"${safeName}" uses the legacy .doc binary format. Please convert it to .docx, .pdf, or .txt.`
    );
  }

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `"${safeName}" has an unsupported format (${ext || "unknown"}). Allowed formats: PDF, DOCX, TXT, MD.`
    );
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw new Error(`"${safeName}" is empty.`);
  }

  const sha256Hash = crypto.createHash("sha256").update(file.buffer).digest("hex");

  if (ext === ".pdf") {
    const header = file.buffer.subarray(0, 5).toString("ascii");
    if (!header.startsWith("%PDF-")) {
      throw new Error(`"${safeName}" does not appear to be a valid PDF document.`);
    }
    try {
      const pdf = await getDocumentProxy(new Uint8Array(file.buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      const cleaned = cleanText(typeof text === "string" ? text : "");
      if (cleaned.length < 20) {
        throw new Error(
          `"${safeName}" contains little or no selectable text (it may be a scanned image PDF). Please provide a text-based PDF, DOCX, or TXT file.`
        );
      }
      return {
        originalFilename: safeName,
        mimeType: "application/pdf",
        fileExtension: "pdf",
        fileSizeBytes: file.size || file.buffer.length,
        sha256Hash,
        extractedText: cleaned,
        buffer: file.buffer,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("selectable text")) {
        throw err;
      }
      throw new Error(
        `Failed to extract text from PDF "${safeName}". Ensure the file is not password-protected or corrupted.`
      );
    }
  }

  if (ext === ".docx") {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const cleaned = cleanText(result.value || "");
      if (cleaned.length < 20) {
        throw new Error(
          `"${safeName}" contains little or no readable text. Ensure it is not image-only.`
        );
      }
      return {
        originalFilename: safeName,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        fileExtension: "docx",
        fileSizeBytes: file.size || file.buffer.length,
        sha256Hash,
        extractedText: cleaned,
        buffer: file.buffer,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes("little or no readable text")) {
        throw err;
      }
      throw new Error(
        `Could not parse DOCX "${safeName}". Confirm it is not password-protected or corrupted.`
      );
    }
  }

  const cleaned = cleanText(file.buffer.toString("utf8"));
  if (cleaned.length < 20) {
    throw new Error(`"${safeName}" contains insufficient readable text.`);
  }
  return {
    originalFilename: safeName,
    mimeType: "text/plain;charset=utf-8",
    fileExtension: ext === ".md" ? "md" : "txt",
    fileSizeBytes: file.size || file.buffer.length,
    sha256Hash,
    extractedText: cleaned,
    buffer: file.buffer,
  };
}

export function buildTextUploadedFile(label: string, text: string): ParsedUploadedFile {
  const safeName = sanitizeFilename(label.endsWith(".txt") ? label : `${label}.txt`);
  const cleaned = cleanText(text);
  const buffer = Buffer.from(cleaned, "utf8");
  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");
  return {
    originalFilename: safeName,
    mimeType: "text/plain;charset=utf-8",
    fileExtension: "txt",
    fileSizeBytes: buffer.length,
    sha256Hash,
    extractedText: cleaned,
    buffer,
  };
}
