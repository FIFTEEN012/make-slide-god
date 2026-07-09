import { NextRequest } from 'next/server';
import { planPresentation } from '@/lib/planner';
import { researchTopic } from '@/lib/researcher';
import { formatSSE } from '@/lib/file-utils';
import type { SSEEvent } from '@/types';
import {
  VALID_LANGUAGE_MODEL_IDS,
  DEFAULT_LANGUAGE_MODEL_ID,
} from '@/lib/models';
import { getApiAccess } from '@/lib/api-auth';
import { getRequestOpenAIApiKey } from '@/lib/request-openai';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import {
  normalizeDocumentContext,
  normalizePrompt,
  ValidationError,
} from '@/lib/presentation-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const access = await getApiAccess(request);
  const rl = checkRateLimit(`plan:${access?.mode === 'api-key' ? ip : access?.userId ?? ip}`, 10, 10 * 60 * 1000);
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
    prompt?: unknown;
    languageModel?: unknown;
    documentContext?: unknown;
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

  let prompt: string;
  let documentContext: string | undefined;
  try {
    prompt = normalizePrompt(body.prompt);
    documentContext = normalizeDocumentContext(body.documentContext);
  } catch (error) {
    const message = error instanceof ValidationError ? error.message : 'Invalid request body';
    return new Response(formatSSE({ type: 'error', message }), {
      status: 400,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  }

  const languageModel =
    typeof body.languageModel === 'string' && VALID_LANGUAGE_MODEL_IDS.includes(body.languageModel)
      ? body.languageModel
      : DEFAULT_LANGUAGE_MODEL_ID;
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
        enqueue({
          type: 'progress',
          step: 'researching',
          detail: 'กำลังค้นหาข้อมูลจากอินเทอร์เน็ต...',
          percent: 0,
        });

        const webResearch = await researchTopic(prompt, openaiApiKey);

        enqueue({
          type: 'progress',
          step: 'researching',
          detail: webResearch
            ? 'ค้นหาข้อมูลสำเร็จ กำลังวางแผนสไลด์...'
            : 'ค้นหาข้อมูลไม่สำเร็จ ดำเนินการต่อ...',
          percent: 40,
        });

        enqueue({
          type: 'progress',
          step: 'planning',
          detail: 'กำลังวิเคราะห์และวางแผนสไลด์...',
          percent: 50,
        });

        const plan = await planPresentation(
          prompt,
          languageModel,
          documentContext,
          webResearch,
          openaiApiKey,
        );

        enqueue({
          type: 'progress',
          step: 'planning',
          detail: `วางแผนสำเร็จ: "${plan.presentationTitle}" (${plan.slides.length} สไลด์)`,
          percent: 100,
        });
        enqueue({ type: 'plan_ready', plan });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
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
