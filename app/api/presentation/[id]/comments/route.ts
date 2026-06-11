import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUser } from '@/lib/access-control';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const { searchParams } = new URL(request.url);
  const slideNumber = searchParams.get('slideNumber');

  const rows = await sql`
    SELECT id FROM presentations WHERE id = ${presentationId}
  `;
  if (!rows[0]) return NextResponse.json({ error: 'Presentation not found' }, { status: 404 });

  const comments = slideNumber
    ? await sql`
        SELECT id, slide_number, user_name, user_avatar, content, created_at
        FROM slide_comments
        WHERE presentation_id = ${presentationId} AND slide_number = ${parseInt(slideNumber, 10)}
        ORDER BY created_at ASC
      `
    : await sql`
        SELECT id, slide_number, user_name, user_avatar, content, created_at
        FROM slide_comments
        WHERE presentation_id = ${presentationId}
        ORDER BY created_at ASC
      `;

  return NextResponse.json(comments);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { slideNumber?: unknown; content?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const slideNumber = typeof body.slideNumber === 'number' ? body.slideNumber : null;
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!slideNumber || !content) return NextResponse.json({ error: 'slideNumber and content are required' }, { status: 400 });

  const rows = await sql`
    INSERT INTO slide_comments (presentation_id, slide_number, user_id, user_name, user_avatar, content)
    VALUES (${presentationId}, ${slideNumber}, ${user.id}, ${user.name ?? 'ผู้ใช้'}, ${user.image ?? null}, ${content})
    RETURNING id, slide_number, user_name, user_avatar, content, created_at
  `;

  return NextResponse.json(rows[0]);
}
