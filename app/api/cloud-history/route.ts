import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { sql } from '@/lib/db';
import {
  normalizePresentationTitle,
  normalizeSlides,
  normalizeVisualStyle,
  ValidationError,
} from '@/lib/presentation-validation';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json([]);

  const rows = await sql`
    SELECT id, title, slide_count, visual_style, created_at
    FROM presentations
    WHERE user_id = ${session.user.id}
    ORDER BY created_at DESC
    LIMIT 20
  `;
  return NextResponse.json(rows);
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { title?: unknown; visualStyle?: unknown; slides?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  try {
    const title = normalizePresentationTitle(body.title ?? 'Untitled');
    const visualStyle = normalizeVisualStyle(body.visualStyle);
    const slides = normalizeSlides(body.slides);
    const presId = crypto.randomUUID();

    await sql.transaction((txn) => [
      txn`
        INSERT INTO presentations (id, user_id, title, slide_count, visual_style)
        VALUES (${presId}, ${session.user.id}, ${title}, ${slides.length}, ${visualStyle})
      `,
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
          ${presId},
          ${slide.slideNumber},
          ${slide.slideType},
          ${slide.title},
          ${JSON.stringify(slide.bulletPoints)},
          ${slide.imageBase64},
          ${slide.speakerNotes ?? null}
        )
      `),
    ]);

    return NextResponse.json({ id: presId });
  } catch (error) {
    if (error instanceof ValidationError) {
      console.warn('[cloud-history.post] validation failed');
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
