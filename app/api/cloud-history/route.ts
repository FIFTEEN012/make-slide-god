import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { sql } from '@/lib/db';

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

  let body: { title?: unknown; slideCount?: unknown; visualStyle?: unknown; slides?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const title = typeof body.title === 'string' ? body.title : 'Untitled';
  const slideCount = typeof body.slideCount === 'number' ? body.slideCount : 0;
  const visualStyle = typeof body.visualStyle === 'string' ? body.visualStyle : '';
  const slides = Array.isArray(body.slides) ? (body.slides as Record<string, unknown>[]) : [];

  const rows = await sql`
    INSERT INTO presentations (user_id, title, slide_count, visual_style)
    VALUES (${session.user.id}, ${title}, ${slideCount}, ${visualStyle})
    RETURNING id
  `;
  const presId = rows[0].id as string;

  for (const s of slides) {
    await sql`
      INSERT INTO presentation_slides (presentation_id, slide_number, slide_type, title, bullet_points, image_base64, speaker_notes)
      VALUES (
        ${presId},
        ${typeof s.slideNumber === 'number' ? s.slideNumber : 0},
        ${typeof s.slideType === 'string' ? s.slideType : 'content'},
        ${typeof s.title === 'string' ? s.title : null},
        ${JSON.stringify(Array.isArray(s.bulletPoints) ? s.bulletPoints : [])},
        ${typeof s.imageBase64 === 'string' ? s.imageBase64 : null},
        ${typeof s.speakerNotes === 'string' ? s.speakerNotes : null}
      )
    `;
  }

  return NextResponse.json({ id: presId });
}
