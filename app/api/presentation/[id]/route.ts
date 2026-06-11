import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { buildPresentationView, getCurrentUserId } from '@/lib/access-control';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const userId = await getCurrentUserId();

  const rows = await sql`
    SELECT id, title, slide_count, visual_style, share_token, user_id
    FROM presentations WHERE id = ${presentationId}
  `;
  if (!rows[0]) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const pres = rows[0];

  const isOwner = userId === pres.user_id;

  const slides = await sql`
    SELECT id, slide_number, slide_type, title, bullet_points, image_base64, speaker_notes
    FROM presentation_slides
    WHERE presentation_id = ${presentationId}
    ORDER BY slide_number ASC
  `;

  return NextResponse.json(buildPresentationView(pres, slides, isOwner));
}

// DELETE — owner only. FK CASCADE removes slides, comments, quiz_responses, bookmarks.
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rows = await sql`
    SELECT id FROM presentations WHERE id = ${presentationId} AND user_id = ${userId}
  `;
  if (!rows[0]) {
    return NextResponse.json({ error: 'Not found or not owner' }, { status: 403 });
  }

  await sql`DELETE FROM presentations WHERE id = ${presentationId}`;
  return NextResponse.json({ ok: true });
}

// PUT — update presentation title, slide count, and slides
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Verify ownership
  const rows = await sql`
    SELECT id FROM presentations WHERE id = ${presentationId} AND user_id = ${userId}
  `;
  if (!rows[0]) {
    return NextResponse.json({ error: 'Not found or not owner' }, { status: 403 });
  }

  let body: {
    title?: string;
    slides?: Array<{
      slideNumber: number;
      slideType: string;
      title: string;
      bulletPoints: string[];
      imageBase64: string;
      speakerNotes?: string;
    }>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const title = body.title || 'Untitled';
  const slides = body.slides || [];

  // Update presentation details
  await sql`
    UPDATE presentations
    SET title = ${title}, slide_count = ${slides.length}
    WHERE id = ${presentationId}
  `;

  // Replace slides
  await sql`DELETE FROM presentation_slides WHERE presentation_id = ${presentationId}`;

  for (const s of slides) {
    await sql`
      INSERT INTO presentation_slides (presentation_id, slide_number, slide_type, title, bullet_points, image_base64, speaker_notes)
      VALUES (
        ${presentationId},
        ${s.slideNumber},
        ${s.slideType || 'content'},
        ${s.title},
        ${JSON.stringify(s.bulletPoints)},
        ${s.imageBase64},
        ${s.speakerNotes || null}
      )
    `;
  }

  return NextResponse.json({ ok: true });
}

