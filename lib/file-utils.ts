import type { SSEEvent } from '@/types';

export function formatSSE(event: SSEEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

// pptxgenjs v4 may return Buffer | Uint8Array | Blob | ArrayBuffer depending on
// runtime. Normalize to base64 string safely.
export async function bufferToBase64(
  data: Buffer | Uint8Array | ArrayBuffer | Blob,
): Promise<string> {
  if (Buffer.isBuffer(data)) return data.toString('base64');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('base64');
  if (data instanceof Uint8Array) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64');
  }
  // Blob (web)
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    const ab = await data.arrayBuffer();
    return Buffer.from(ab).toString('base64');
  }
  throw new Error('bufferToBase64: unsupported data type');
}

export function sanitizeFileName(name: string): string {
  return name
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, '_')
    .trim()
    .slice(0, 100);
}
