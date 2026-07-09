import { NextRequest } from 'next/server';
import { getApiAccess } from '@/lib/api-auth';
import { bufferToBase64, formatSSE, sanitizeFileName } from '@/lib/file-utils';
import { generateSlideImage } from '@/lib/image-generator';
import { VALID_IMAGE_MODEL_IDS, DEFAULT_IMAGE_MODEL_ID } from '@/lib/models';
import { buildPptx } from '@/lib/ppt-generator';
import { getRequestOpenAIApiKey } from '@/lib/request-openai';
import {
  normalizePresentationTitle,
  normalizeSlides,
  normalizeVisualStyle,
  ValidationError,
} from '@/lib/presentation-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import type { SSEEvent } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const CONCURRENCY = 3;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`regenerate-all:${ip}`, 3, 10 * 60 * 1000);
  if (!rl.ok) {
    return new Response(
      formatSSE({
        type: 'error',
        message: `Rate limit exceeded: ${rl.limit} requests / 10 minutes. Retry in ${rl.retryAfterSec}s.`,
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
    openaiApiKey?: unknown;
    openai_api_key?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return new Response(formatSSE({ type: 'error', message: 'Invalid JSON in request body' }), {
      status: 400,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }

  let slides;
  let presentationTitle: string;
  let visualStyle: string;
  try {
    slides = normalizeSlides(body.slides);
    presentationTitle = normalizePresentationTitle(body.presentationTitle ?? 'Presentation');
    visualStyle = normalizeVisualStyle(body.visualStyle);
  } catch (error) {
    const message = error instanceof ValidationError ? error.message : 'Invalid request body';
    return new Response(formatSSE({ type: 'error', message }), {
      status: 400,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }

  const access = await getApiAccess(request);
  if (!access) {
    return Response.json(
      { error: 'Unauthorized. Sign in or provide x-api-key / Authorization: Bearer <API_ACCESS_KEY>.' },
      { status: 401 },
    );
  }

  const imageModel =
    typeof body.imageModel === 'string' && VALID_IMAGE_MODEL_IDS.includes(body.imageModel)
      ? body.imageModel
      : DEFAULT_IMAGE_MODEL_ID;
  const openaiApiKey = getRequestOpenAIApiKey(request, body);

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
        const slideResults: Array<{ imageBase64: string; speakerNotes?: string } | null> =
          new Array(totalSlides).fill(null);
        let completedCount = 0;

        enqueue({
          type: 'progress',
          step: 'images',
          detail: `Regenerating images 0/${totalSlides}...`,
          percent: 0,
        });

        const sortedSlides = [...slides].sort((a, b) => a.slideNumber - b.slideNumber);
        for (let batchStart = 0; batchStart < totalSlides; batchStart += CONCURRENCY) {
          const batch = sortedSlides.slice(batchStart, batchStart + CONCURRENCY);
          const batchResults = await Promise.allSettled(
            batch.map(async (slide) => {
              const generated = await generateSlideImage(
                slide.imagePrompt ?? slide.title,
                imageModel,
                visualStyle || undefined,
                openaiApiKey,
              );

              slideResults[slide.slideNumber - 1] = {
                imageBase64: generated.imageBase64,
                speakerNotes: slide.speakerNotes,
              };

              completedCount++;
              const percent = Math.round((completedCount / totalSlides) * 85);
              enqueue({
                type: 'progress',
                step: 'images',
                detail: `Regenerated ${completedCount}/${totalSlides}`,
                percent,
              });
              enqueue({
                type: 'slide_ready',
                slideNumber: slide.slideNumber,
                slideType: slide.slideType,
                title: slide.title,
                bulletPoints: slide.bulletPoints,
                imagePrompt: slide.imagePrompt ?? slide.title,
                imageBase64: generated.imageBase64,
                speakerNotes: slide.speakerNotes,
              });
            }),
          );

          const failed = batchResults.find((result) => result.status === 'rejected');
          if (failed && failed.status === 'rejected') {
            throw failed.reason instanceof Error ? failed.reason : new Error(String(failed.reason));
          }
        }

        enqueue({
          type: 'progress',
          step: 'building',
          detail: 'Building refreshed PowerPoint...',
          percent: 92,
        });

        const slidesWithImages = sortedSlides.map((slide) => ({
          imageBase64: slideResults[slide.slideNumber - 1]?.imageBase64 ?? '',
          slideType: slide.slideType,
          title: slide.title,
          bulletPoints: slide.bulletPoints,
          speakerNotes: slide.speakerNotes,
        }));

        const buffer = await buildPptx(presentationTitle, slidesWithImages);
        const pptxBase64 = await bufferToBase64(buffer);
        const fileName = `${sanitizeFileName(presentationTitle)}.pptx`;

        enqueue({
          type: 'progress',
          step: 'complete',
          detail: 'Complete!',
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
        const message = error instanceof Error ? error.message : 'Unknown error';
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
