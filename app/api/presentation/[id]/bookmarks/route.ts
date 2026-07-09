import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { requirePresentationOwner } from '@/lib/access-control';
import { ensurePositiveInteger, ValidationError } from '@/lib/presentation-validation';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const presentation = await requirePresentationOwner(presentationId);
  if (!presentation) return NextResponse.json({ bookmarkedSlides: [] });

  const rows = await sql`
    SELECT slide_number FROM slide_bookmarks
    WHERE user_id = ${presentation.user_id} AND presentation_id = ${presentationId}
    ORDER BY slide_number ASC
  `;
  return NextResponse.json({ bookmarkedSlides: rows.map((row) => row.slide_number) });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const presentation = await requirePresentationOwner(presentationId);
  if (!presentation) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { slideNumber?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  try {
    const slideNumber = ensurePositiveInteger(body.slideNumber, 'slideNumber');
    const existing = await sql`
      SELECT 1 FROM slide_bookmarks
      WHERE user_id = ${presentation.user_id} AND presentation_id = ${presentationId} AND slide_number = ${slideNumber}
    `;

    if (existing.length > 0) {
      await sql`
        DELETE FROM slide_bookmarks
        WHERE user_id = ${presentation.user_id} AND presentation_id = ${presentationId} AND slide_number = ${slideNumber}
      `;
      return NextResponse.json({ bookmarked: false });
    }

    await sql`
      INSERT INTO slide_bookmarks (user_id, presentation_id, slide_number)
      VALUES (${presentation.user_id}, ${presentationId}, ${slideNumber})
    `;

    return NextResponse.json({ bookmarked: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
