import { NextRequest } from 'next/server';
import { generateSlideImage } from '@/lib/image-generator';
import { buildPptx } from '@/lib/ppt-generator';
import { formatSSE, bufferToBase64, sanitizeFileName } from '@/lib/file-utils';
import type { SSEEvent } from '@/types';
import {
  VALID_IMAGE_MODEL_IDS,
  DEFAULT_IMAGE_MODEL_ID,
} from '@/lib/models';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const CONCURRENCY = 3;

interface SlideInput {
  slideNumber: number;
  imagePrompt: string;
  speakerNotes?: string;
}

export async function POST(request: NextRequest) {
  // Rate limit: 3 regenerate-all / 10 min per IP (expensive full-deck operation)
  const ip = getClientIp(request);
  const rl = checkRateLimit(`regenerate-all:${ip}`, 3, 10 * 60 * 1000);
  if (!rl.ok) {
    return new Response(
      formatSSE({
        type: 'error',
        message: `เกินขีดจำกัด ${rl.limit} ครั้ง/10 นาที กรุณารอ ${rl.retryAfterSec} วินาที`,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'text/event-stream',
          'Retry-After': String(rl.retryAfterSec),
        },
      },
    );
  }

  let body: {
    slides?: unknown;
    imageModel?: unknown;
    visualStyle?: unknown;
    presentationTitle?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return new Response(
      formatSSE({ type: 'error', message: 'Invalid JSON in request body' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }

  if (!Array.isArray(body?.slides) || body.slides.length === 0) {
    return new Response(
      formatSSE({ type: 'error', message: 'ข้อมูล slides ไม่ถูกต้อง' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }

  const slides = body.slides as SlideInput[];
  const presentationTitle =
    typeof body.presentationTitle === 'string' ? body.presentationTitle : 'Presentation';

  const rawImageModel = body?.imageModel;
  const imageModel: string =
    typeof rawImageModel === 'string' && VALID_IMAGE_MODEL_IDS.includes(rawImageModel)
      ? rawImageModel
      : DEFAULT_IMAGE_MODEL_ID;

  const visualStyle = typeof body?.visualStyle === 'string' ? body.visualStyle : '';

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const enqueue = (event: SSEEvent) => {
        try {
          controller.enqueue(encoder.encode(formatSSE(event)));
        } catch {
          // Controller may already be closed
        }
      };

      try {
        const totalSlides = slides.length;
        // Pre-allocate in slide-number order
        const slideResults: Array<{ imageBase64: string; speakerNotes?: string } | null> =
          new Array(totalSlides).fill(null);
        let completedCount = 0;

        enqueue({
          type: 'progress',
          step: 'images',
          detail: `กำลังสร้างภาพใหม่ 0/${totalSlides} สไลด์...`,
          percent: 0,
        });

        // ── Parallel batched image generation ─────────────────────────────────
        const sortedSlides = [...slides].sort((a, b) => a.slideNumber - b.slideNumber);

        for (let batchStart = 0; batchStart < totalSlides; batchStart += CONCURRENCY) {
          const batch = sortedSlides.slice(batchStart, batchStart + CONCURRENCY);

          const batchResults = await Promise.allSettled(
            batch.map(async (slide) => {
              const generated = await generateSlideImage(
                slide.imagePrompt,
                imageModel,
                visualStyle,
              );

              const idx = slide.slideNumber - 1;
              slideResults[idx] = {
                imageBase64: generated.imageBase64,
                speakerNotes: slide.speakerNotes,
              };

              completedCount++;
              const percent = Math.round((completedCount / totalSlides) * 85);

              enqueue({
                type: 'progress',
                step: 'images',
                detail: `สร้างภาพใหม่เสร็จ ${completedCount}/${totalSlides}`,
                percent,
              });

              enqueue({
                type: 'slide_ready',
                slideNumber: slide.slideNumber,
                slideType: 'content', // placeholder — client keeps existing slideType
                title: '',            // client keeps existing title
                bulletPoints: [],     // client keeps existing bullets
                imagePrompt: slide.imagePrompt,
                imageBase64: generated.imageBase64,
                speakerNotes: slide.speakerNotes,
              });
            }),
          );

          const failed = batchResults.find((r) => r.status === 'rejected');
          if (failed && failed.status === 'rejected') {
            throw failed.reason instanceof Error
              ? failed.reason
              : new Error(String(failed.reason));
          }
        }

        // ── Rebuild PPTX ──────────────────────────────────────────────────────
        enqueue({
          type: 'progress',
          step: 'building',
          detail: 'กำลังสร้างไฟล์ PowerPoint ใหม่...',
          percent: 92,
        });

        const slidesWithImages = sortedSlides.map((slide) => ({
          imageBase64: slideResults[slide.slideNumber - 1]?.imageBase64 ?? '',
          speakerNotes: slide.speakerNotes,
        }));

        const buffer = await buildPptx(presentationTitle, slidesWithImages);
        const pptxBase64 = await bufferToBase64(buffer);
        const fileName = `${sanitizeFileName(presentationTitle)}.pptx`;

        enqueue({
          type: 'progress',
          step: 'complete',
          detail: 'เสร็จสมบูรณ์!',
          percent: 100,
        });

        enqueue({
          type: 'complete',
          pptxBase64,
          fileName,
          presentationTitle,
          visualStyle,
          actualSlideCount: totalSlides,
          imageQualityId: 'low',
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
        enqueue({ type: 'error', message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
