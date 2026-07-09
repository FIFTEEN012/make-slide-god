import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUser, requirePresentationAccess } from '@/lib/access-control';
import {
  ensurePositiveInteger,
  normalizeCommentContent,
  ValidationError,
} from '@/lib/presentation-validation';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const access = await requirePresentationAccess(request, presentationId);
  if (!access) return NextResponse.json({ error: 'Presentation not found or access denied' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const slideNumber = searchParams.get('slideNumber');

  try {
    const parsedSlideNumber = slideNumber ? ensurePositiveInteger(Number(slideNumber), 'slideNumber') : null;
    const comments = parsedSlideNumber
      ? await sql`
          SELECT id, slide_number, user_name, user_avatar, content, created_at
          FROM slide_comments
          WHERE presentation_id = ${presentationId} AND slide_number = ${parsedSlideNumber}
          ORDER BY created_at ASC
        `
      : await sql`
          SELECT id, slide_number, user_name, user_avatar, content, created_at
          FROM slide_comments
          WHERE presentation_id = ${presentationId}
          ORDER BY created_at ASC
        `;

    return NextResponse.json(comments);
  } catch (error) {
    if (error instanceof ValidationError) {
      console.warn('[comments.get] validation failed');
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const access = await requirePresentationAccess(request, presentationId);
  if (!access) return NextResponse.json({ error: 'Presentation not found or access denied' }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { slideNumber?: unknown; content?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  try {
    const slideNumber = ensurePositiveInteger(body.slideNumber, 'slideNumber');
    const content = normalizeCommentContent(body.content);
    const rows = await sql`
      INSERT INTO slide_comments (presentation_id, slide_number, user_id, user_name, user_avatar, content)
      VALUES (${presentationId}, ${slideNumber}, ${user.id}, ${user.name ?? 'ผู้ใช้'}, ${user.image ?? null}, ${content})
      RETURNING id, slide_number, user_name, user_avatar, content, created_at
    `;

    return NextResponse.json(rows[0]);
  } catch (error) {
    if (error instanceof ValidationError) {
      console.warn('[comments.post] validation failed');
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
