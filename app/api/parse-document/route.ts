import { NextRequest, NextResponse } from 'next/server';
import { parseDocument } from '@/lib/doc-parser';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`parse:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: `เกินขีดจำกัด ${rl.limit} ครั้ง/10 นาที กรุณารอ ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'ไม่สามารถอ่าน form data ได้' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: 'ไม่พบไฟล์ที่อัพโหลด' }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: 'ไฟล์มีขนาดใหญ่เกินไป (สูงสุด 10 MB)' }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  try {
    const result = await parseDocument(buffer, file.name);
    return NextResponse.json({
      text: result.text,
      wordCount: result.wordCount,
      fileName: result.fileName,
      fileType: result.fileType,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ได้';
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
