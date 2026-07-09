import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import {
  buildPresentationView,
  requirePresentationAccess,
  requirePresentationOwner,
} from '@/lib/access-control';
import {
  normalizePresentationTitle,
  normalizeSlides,
  ValidationError,
} from '@/lib/presentation-validation';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const access = await requirePresentationAccess(request, presentationId);
  if (!access) {
    return NextResponse.json({ error: 'Presentation not found or access denied' }, { status: 403 });
  }

  const slides = await sql`
    SELECT id, slide_number, slide_type, title, bullet_points, image_base64, speaker_notes
    FROM presentation_slides
    WHERE presentation_id = ${presentationId}
    ORDER BY slide_number ASC
  `;

  return NextResponse.json(buildPresentationView(access.presentation, slides, access.accessMode));
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const presentation = await requirePresentationOwner(presentationId);
  if (!presentation) {
    return NextResponse.json({ error: 'Not found or not owner' }, { status: 403 });
  }

  await sql`DELETE FROM presentations WHERE id = ${presentationId}`;
  return NextResponse.json({ ok: true });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const presentation = await requirePresentationOwner(presentationId);
  if (!presentation) {
    return NextResponse.json({ error: 'Not found or not owner' }, { status: 403 });
  }

  let body: { title?: unknown; slides?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const title = normalizePresentationTitle(body.title ?? presentation.title);
    const slides = normalizeSlides(body.slides);

    await sql.transaction((txn) => [
      txn`
        UPDATE presentations
        SET title = ${title}, slide_count = ${slides.length}
        WHERE id = ${presentationId}
      `,
      txn`DELETE FROM presentation_slides WHERE presentation_id = ${presentationId}`,
      ...slides.map((slide) => txn`
        INSERT INTO presentation_slides (
          presentation_id,
          slide_number,
          slide_type,
          title,
          bullet_points,
          image_base64,
          speaker_notes
        )
        VALUES (
          ${presentationId},
          ${slide.slideNumber},
          ${slide.slideType},
          ${slide.title},
          ${JSON.stringify(slide.bulletPoints)},
          ${slide.imageBase64},
          ${slide.speakerNotes ?? null}
        )
      `),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ValidationError) {
      console.warn('[presentation.put] validation failed');
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
