import mammoth from 'mammoth';
// pdf-parse is CJS-only; dynamic require avoids ESM default-export issues
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse') as (buf: Buffer) => Promise<{ text: string }>;

export interface ParsedDocument {
  text: string;
  wordCount: number;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt';
}

const MAX_CHARS = 20000;

// PDF starts with "%PDF-" (25 50 44 46 2D)
function isPdf(buf: Buffer): boolean {
  return buf.length >= 5 && buf.slice(0, 5).toString('ascii') === '%PDF-';
}

// DOCX is a ZIP archive: starts with "PK\x03\x04"
function isDocx(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04
  );
}

// Probabilistic text check: mostly printable + valid UTF-8
function looksLikeText(buf: Buffer): boolean {
  const sample = buf.slice(0, 4096);
  let printable = 0;
  for (const b of sample) {
    if (b === 0) return false; // NUL byte → binary
    if (b === 9 || b === 10 || b === 13 || (b >= 0x20 && b <= 0x7e) || b >= 0x80) printable++;
  }
  return printable / Math.max(1, sample.length) > 0.9;
}

export async function parseDocument(
  buffer: Buffer,
  fileName: string,
): Promise<ParsedDocument> {
  const lower = fileName.toLowerCase();
  let text = '';
  let fileType: ParsedDocument['fileType'];

  if (lower.endsWith('.pdf')) {
    if (!isPdf(buffer)) throw new Error('ไฟล์ไม่ใช่ PDF ที่ถูกต้อง (magic byte ไม่ตรง)');
    fileType = 'pdf';
    try {
      const data = await pdfParse(buffer);
      text = data.text;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่ทราบสาเหตุ';
      throw new Error(`อ่านไฟล์ PDF ไม่สำเร็จ: ${msg}`);
    }
  } else if (lower.endsWith('.docx')) {
    if (!isDocx(buffer)) throw new Error('ไฟล์ไม่ใช่ DOCX ที่ถูกต้อง (magic byte ไม่ตรง)');
    fileType = 'docx';
    try {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่ทราบสาเหตุ';
      throw new Error(`อ่านไฟล์ DOCX ไม่สำเร็จ: ${msg}`);
    }
  } else if (lower.endsWith('.txt')) {
    if (!looksLikeText(buffer)) throw new Error('ไฟล์ไม่ใช่ข้อความที่อ่านได้');
    fileType = 'txt';
    text = buffer.toString('utf-8');
  } else {
    throw new Error('ไฟล์ที่รองรับ: .pdf, .docx, .txt เท่านั้น');
  }

  // Normalize whitespace
  text = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();

  // Truncate if too long
  if (text.length > MAX_CHARS) {
    text = text.slice(0, MAX_CHARS) + '\n\n[...เนื้อหาถูกตัดทอนเนื่องจากมีความยาวเกิน 20,000 ตัวอักษร]';
  }

  const wordCount = text.split(/\s+/).filter(Boolean).length;

  return { text, wordCount, fileName, fileType };
}
