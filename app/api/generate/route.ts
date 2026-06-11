import { NextRequest } from 'next/server';
import { planPresentation } from '@/lib/planner';
import { researchTopic } from '@/lib/researcher';
import { formatSSE } from '@/lib/file-utils';
import type { SSEEvent } from '@/types';
import {
  VALID_LANGUAGE_MODEL_IDS,
  DEFAULT_LANGUAGE_MODEL_ID,
} from '@/lib/models';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  // Rate limit: 10 plan requests / 10 min per IP (planning is cheap)
  const ip = getClientIp(request);
  const rl = checkRateLimit(`plan:${ip}`, 10, 10 * 60 * 1000);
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
  };
  try {
    body = await request.json();
  } catch {
    return new Response(
      formatSSE({ type: 'error', message: 'Invalid JSON in request body' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }

  const prompt = body?.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return new Response(
      formatSSE({ type: 'error', message: 'กรุณาระบุ prompt ที่ต้องการ' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }
  if (prompt.length > 10000) {
    return new Response(
      formatSSE({ type: 'error', message: 'Prompt ยาวเกินไป (สูงสุด 10000 ตัวอักษร)' }),
      { status: 400, headers: { 'Content-Type': 'text/event-stream' } },
    );
  }

  const rawLangModel = body?.languageModel;
  const languageModel: string =
    typeof rawLangModel === 'string' && VALID_LANGUAGE_MODEL_IDS.includes(rawLangModel)
      ? rawLangModel
      : DEFAULT_LANGUAGE_MODEL_ID;

  const documentContext =
    typeof body?.documentContext === 'string' && body.documentContext.trim()
      ? body.documentContext.trim().slice(0, 20000)
      : undefined;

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
        // ── Research step ────────────────────────────────────────────────────
        enqueue({
          type: 'progress',
          step: 'researching',
          detail: 'กำลังค้นหาข้อมูลจากอินเทอร์เน็ต...',
          percent: 0,
        });

        const webResearch = await researchTopic(prompt.trim());

        enqueue({
          type: 'progress',
          step: 'researching',
          detail: webResearch
            ? 'ค้นหาข้อมูลสำเร็จ — กำลังวางแผนสไลด์...'
            : 'ค้นหาข้อมูลไม่สำเร็จ — ดำเนินการต่อ...',
          percent: 40,
        });

        // ── Planning step ─────────────────────────────────────────────────────
        enqueue({
          type: 'progress',
          step: 'planning',
          detail: 'กำลังวิเคราะห์และวางแผนสไลด์...',
          percent: 50,
        });

        const plan = await planPresentation(prompt.trim(), languageModel, documentContext, webResearch);

        enqueue({
          type: 'progress',
          step: 'planning',
          detail: `วางแผนสำเร็จ: "${plan.presentationTitle}" (${plan.slides.length} สไลด์)`,
          percent: 100,
        });

        // Send the plan to the frontend for review before image generation
        enqueue({ type: 'plan_ready', plan });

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
