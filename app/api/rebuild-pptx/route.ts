import { NextRequest } from 'next/server';
import { buildPptxWithText } from '@/lib/ppt-generator';
import { bufferToBase64, sanitizeFileName } from '@/lib/file-utils';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 60;

interface RebuildRequest {
  presentationTitle: string;
  slides: Array<{
    slideNumber: number;
    title: string;
    bulletPoints: string[];
    imageBase64: string;
    speakerNotes?: string;
  }>;
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`rebuild:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.ok) {
    return Response.json(
      { error: `เกินขีดจำกัด ${rl.limit} ครั้ง/10 นาที กรุณารอ ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: RebuildRequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body?.presentationTitle || typeof body.presentationTitle !== 'string') {
    return Response.json({ error: 'presentationTitle is required' }, { status: 400 });
  }
  if (!Array.isArray(body.slides) || body.slides.length === 0) {
    return Response.json({ error: 'slides array is required' }, { status: 400 });
  }

  const slides = body.slides
    .sort((a, b) => a.slideNumber - b.slideNumber)
    .map((s) => ({
      imageBase64: typeof s.imageBase64 === 'string' ? s.imageBase64 : '',
      title: typeof s.title === 'string' ? s.title : '',
      bulletPoints: Array.isArray(s.bulletPoints) ? s.bulletPoints.map(String) : [],
      speakerNotes: typeof s.speakerNotes === 'string' ? s.speakerNotes : undefined,
    }));

  try {
    const pptxBuffer = await buildPptxWithText(body.presentationTitle, slides);
    const pptxBase64 = await bufferToBase64(pptxBuffer);
    const fileName = `${sanitizeFileName(body.presentationTitle)}.pptx`;

    return Response.json({ pptxBase64, fileName });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to rebuild PPTX';
    return Response.json({ error: message }, { status: 500 });
  }
}
