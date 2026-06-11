import { NextRequest } from 'next/server';
import { openai } from '@/lib/openai';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`tts:${ip}`, 30, 10 * 60 * 1000);
  if (!rl.ok) {
    return Response.json(
      { error: `เกินขีดจำกัด ${rl.limit} ครั้ง/10 นาที กรุณารอ ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: { text?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const text = body?.text;
  if (!text || typeof text !== 'string' || !text.trim()) {
    return Response.json({ error: 'text is required' }, { status: 400 });
  }
  if (text.length > 4096) {
    return Response.json({ error: 'text too long (max 4096 chars)' }, { status: 400 });
  }

  try {
    const mp3 = await openai.audio.speech.create({
      model: 'tts-1',
      voice: 'nova',
      input: text.trim(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      response_format: 'mp3' as any,
    });

    const buffer = Buffer.from(await mp3.arrayBuffer());
    return Response.json({ audioBase64: buffer.toString('base64') });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'TTS generation failed';
    return Response.json({ error: message }, { status: 500 });
  }
}
