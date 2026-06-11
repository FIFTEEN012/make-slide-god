import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { sql } from '@/lib/db';

// GET — list slide_numbers bookmarked by the current user for this presentation
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  if (!userId) return NextResponse.json({ bookmarkedSlides: [] });

  const rows = await sql`
    SELECT slide_number FROM slide_bookmarks
    WHERE user_id = ${userId} AND presentation_id = ${presentationId}
    ORDER BY slide_number ASC
  `;
  return NextResponse.json({ bookmarkedSlides: rows.map((r) => r.slide_number) });
}

// POST — toggle a bookmark for the current user. body: { slideNumber }
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { slideNumber?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const slideNumber = typeof body.slideNumber === 'number' ? body.slideNumber : null;
  if (!slideNumber) return NextResponse.json({ error: 'slideNumber required' }, { status: 400 });

  // Check existing
  const existing = await sql`
    SELECT 1 FROM slide_bookmarks
    WHERE user_id = ${userId} AND presentation_id = ${presentationId} AND slide_number = ${slideNumber}
  `;

  if (existing.length > 0) {
    await sql`
      DELETE FROM slide_bookmarks
      WHERE user_id = ${userId} AND presentation_id = ${presentationId} AND slide_number = ${slideNumber}
    `;
    return NextResponse.json({ bookmarked: false });
  }

  await sql`
    INSERT INTO slide_bookmarks (user_id, presentation_id, slide_number)
    VALUES (${userId}, ${presentationId}, ${slideNumber})
  `;
  return NextResponse.json({ bookmarked: true });
}
