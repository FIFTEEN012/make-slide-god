import { NextRequest } from 'next/server';
import { generateSlideImage } from '@/lib/image-generator';
import { buildPptx } from '@/lib/ppt-generator';
import { formatSSE, bufferToBase64, sanitizeFileName } from '@/lib/file-utils';
import type { SSEEvent, PresentationPlan } from '@/types';
import {
  VALID_IMAGE_MODEL_IDS,
  DEFAULT_IMAGE_MODEL_ID,
} from '@/lib/models';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Number of slides generated concurrently per batch
const CONCURRENCY = 3;

function isValidPlan(plan: unknown): plan is PresentationPlan {
  if (!plan || typeof plan !== 'object') return false;
  const p = plan as Record<string, unknown>;
  return (
    typeof p.presentationTitle === 'string' &&
    p.presentationTitle.length > 0 &&
    typeof p.theme === 'object' &&
    Array.isArray(p.slides) &&
    p.slides.length > 0 &&
    p.slides.every(
      (s) =>
        s &&
        typeof s === 'object' &&
        typeof (s as Record<string, unknown>).slideNumber === 'number' &&
        typeof (s as Record<string, unknown>).title === 'string' &&
        typeof (s as Record<string, unknown>).imagePrompt === 'string',
    )
  );
}

export async function POST(request: NextRequest) {
  // Rate limit: 5 generate-images / 10 min per IP (image gen is expensive)
  const ip = getClientIp(request);
  const rl = checkRateLimit(`generate-images:${ip}`, 5, 10 * 60 * 1000);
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
    plan?: unknown;
    imageModel?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return new Response(
      formatSSE({ type: 'error', message: 'Invalid JSON in request body' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }

  if (!isValidPlan(body?.plan)) {
    return new Response(
      formatSSE({ type: 'error', message: 'ข้อมูล plan ไม่ถูกต้อง กรุณาวางแผนใหม่อีกครั้ง' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }

  const plan = body.plan as PresentationPlan;

  const rawImageModel = body?.imageModel;
  const imageModel: string =
    typeof rawImageModel === 'string' && VALID_IMAGE_MODEL_IDS.includes(rawImageModel)
      ? rawImageModel
      : DEFAULT_IMAGE_MODEL_ID;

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
        const totalSlides = plan.slides.length;
        // Pre-allocate in slide-number order so buildPptxWithText gets the right sequence
        const slideResults: Array<{ imageBase64: string; speakerNotes?: string } | null> =
          new Array(totalSlides).fill(null);
        let completedCount = 0;

        enqueue({
          type: 'progress',
          step: 'images',
          detail: `กำลังสร้างภาพ 0/${totalSlides} สไลด์...`,
          percent: 0,
        });

        // ── Parallel batched image generation ─────────────────────────────────
        for (let batchStart = 0; batchStart < totalSlides; batchStart += CONCURRENCY) {
          const batch = plan.slides.slice(batchStart, batchStart + CONCURRENCY);

          const batchResults = await Promise.allSettled(
            batch.map(async (slide) => {
              const generated = await generateSlideImage(
                slide.imagePrompt,
                imageModel,
                plan.theme.visualStyle,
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
                detail: `สร้างภาพเสร็จ ${completedCount}/${totalSlides}: ${slide.title}`,
                percent,
              });

              enqueue({
                type: 'slide_ready',
                slideNumber: slide.slideNumber,
                slideType: slide.slideType,
                title: slide.title,
                bulletPoints: slide.bulletPoints,
                imagePrompt: slide.imagePrompt,
                imageBase64: generated.imageBase64,
                speakerNotes: slide.speakerNotes,
              });
            }),
          );

          // Fail fast if any slide in this batch errored
          const failed = batchResults.find((r) => r.status === 'rejected');
          if (failed && failed.status === 'rejected') {
            throw failed.reason instanceof Error
              ? failed.reason
              : new Error(String(failed.reason));
          }
        }

        // ── Build PPTX with editable text layers ──────────────────────────────
        enqueue({
          type: 'progress',
          step: 'building',
          detail: 'กำลังสร้างไฟล์ PowerPoint...',
          percent: 92,
        });

        const slidesWithText = plan.slides.map((slide, i) => ({
          imageBase64: slideResults[i]?.imageBase64 ?? '',
          speakerNotes: slide.speakerNotes,
        }));

        const buffer = await buildPptx(plan.presentationTitle, slidesWithText);
        const pptxBase64 = await bufferToBase64(buffer);
        const fileName = `${sanitizeFileName(plan.presentationTitle)}.pptx`;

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
          presentationTitle: plan.presentationTitle,
          visualStyle: plan.theme.visualStyle ?? '',
          actualSlideCount: plan.slides.length,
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
