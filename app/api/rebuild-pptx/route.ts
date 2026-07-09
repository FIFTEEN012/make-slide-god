import { NextRequest } from 'next/server';
import { buildPptx } from '@/lib/ppt-generator';
import { bufferToBase64, sanitizeFileName } from '@/lib/file-utils';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import {
  normalizePresentationTitle,
  normalizeSlides,
  ValidationError,
} from '@/lib/presentation-validation';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`rebuild:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.ok) {
    return Response.json(
      { error: `เกินขีดจำกัด ${rl.limit} ครั้ง/10 นาที กรุณารอ ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: { presentationTitle?: unknown; slides?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const presentationTitle = normalizePresentationTitle(body.presentationTitle);
    const slides = normalizeSlides(body.slides)
      .sort((a, b) => a.slideNumber - b.slideNumber)
      .map((slide) => ({
        imageBase64: slide.imageBase64,
        title: slide.title,
        bulletPoints: slide.bulletPoints,
        speakerNotes: slide.speakerNotes,
      }));

    const pptxBuffer = await buildPptx(presentationTitle, slides);
    const pptxBase64 = await bufferToBase64(pptxBuffer);
    const fileName = `${sanitizeFileName(presentationTitle)}.pptx`;

    return Response.json({ pptxBase64, fileName });
  } catch (error) {
    if (error instanceof ValidationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : 'Failed to rebuild PPTX';
    return Response.json({ error: message }, { status: 500 });
  }
}
