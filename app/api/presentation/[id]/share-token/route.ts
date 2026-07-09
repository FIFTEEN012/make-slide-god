import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { sql } from '@/lib/db';
import { requirePresentationOwner } from '@/lib/access-control';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const presentation = await requirePresentationOwner(presentationId);
  if (!presentation) return NextResponse.json({ error: 'Presentation not found or access denied' }, { status: 403 });

  const shareToken = presentation.share_token ?? randomBytes(24).toString('base64url');
  if (!presentation.share_token) {
    await sql`
      UPDATE presentations
      SET share_token = ${shareToken}
      WHERE id = ${presentationId}
    `;
  }

  return NextResponse.json({ shareUrl: `/presentation/${presentationId}/view?token=${shareToken}` });
}
