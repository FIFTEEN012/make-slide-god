import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sql } from '@/lib/db';
import {
  getCurrentUserId,
  requirePresentationAccess,
  requirePresentationOwner,
} from '@/lib/access-control';
import { ensurePositiveInteger, ValidationError } from '@/lib/presentation-validation';

const QUIZ_COOKIE = 'quiz_session';

function parseCorrectAnswer(notes: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(/(?:เฉลย|à¹€à¸‰à¸¥à¸¢):\s*([A-D])/i);
  return match ? match[1].toUpperCase() : null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const access = await requirePresentationAccess(request, presentationId);
  if (!access) return NextResponse.json({ error: 'Presentation not found or access denied' }, { status: 403 });

  let body: { slideNumber?: unknown; answer?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  let slideNumber: number;
  try {
    slideNumber = ensurePositiveInteger(body.slideNumber, 'slideNumber');
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const answer = typeof body.answer === 'string' ? body.answer.toUpperCase() : '';
  if (!['A', 'B', 'C', 'D'].includes(answer)) {
    return NextResponse.json({ error: 'slideNumber and answer (A-D) required' }, { status: 400 });
  }

  const slideRows = await sql`
    SELECT speaker_notes, slide_type FROM presentation_slides
    WHERE presentation_id = ${presentationId} AND slide_number = ${slideNumber}
  `;
  if (!slideRows[0]) return NextResponse.json({ error: 'Slide not found' }, { status: 404 });
  if (slideRows[0].slide_type !== 'quiz') {
    return NextResponse.json({ error: 'Slide is not a quiz' }, { status: 400 });
  }

  const correctAnswer = parseCorrectAnswer(slideRows[0].speaker_notes as string | null);
  const isCorrect = correctAnswer !== null && answer === correctAnswer;

  const userId = await getCurrentUserId();
  const cookieStore = await cookies();
  let sessionId: string | null = null;
  if (!userId) {
    sessionId = cookieStore.get(QUIZ_COOKIE)?.value ?? null;
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      cookieStore.set(QUIZ_COOKIE, sessionId, {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 60 * 60 * 24 * 30,
        path: '/',
      });
    }
  }

  if (userId) {
    await sql`
      INSERT INTO quiz_responses (presentation_id, slide_number, user_id, answer, is_correct)
      VALUES (${presentationId}, ${slideNumber}, ${userId}, ${answer}, ${isCorrect})
      ON CONFLICT (presentation_id, slide_number, user_id) WHERE user_id IS NOT NULL DO NOTHING
    `;
  } else if (sessionId) {
    await sql`
      INSERT INTO quiz_responses (presentation_id, slide_number, session_id, answer, is_correct)
      VALUES (${presentationId}, ${slideNumber}, ${sessionId}, ${answer}, ${isCorrect})
      ON CONFLICT (presentation_id, slide_number, session_id) WHERE session_id IS NOT NULL DO NOTHING
    `;
  }

  return NextResponse.json({ isCorrect, correctAnswer });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const presentation = await requirePresentationOwner(presentationId);
  if (!presentation) return NextResponse.json({ error: 'Not owner' }, { status: 403 });

  const slideNumberParam = new URL(request.url).searchParams.get('slideNumber');
  let slideNumber: number | null = null;
  if (slideNumberParam) {
    try {
      slideNumber = ensurePositiveInteger(Number(slideNumberParam), 'slideNumber');
    } catch (error) {
      if (error instanceof ValidationError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
  }

  const rows = slideNumber
    ? await sql`
        SELECT answer, COUNT(*)::int AS count
        FROM quiz_responses
        WHERE presentation_id = ${presentationId} AND slide_number = ${slideNumber}
        GROUP BY answer
      `
    : await sql`
        SELECT slide_number, answer, COUNT(*)::int AS count
        FROM quiz_responses
        WHERE presentation_id = ${presentationId}
        GROUP BY slide_number, answer
      `;

  return NextResponse.json({ results: rows });
}
