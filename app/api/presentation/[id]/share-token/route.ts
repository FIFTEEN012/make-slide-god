import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { getCurrentUserId } from '@/lib/access-control';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: presentationId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rows = await sql`
    SELECT id FROM presentations WHERE id = ${presentationId} AND user_id = ${userId}
  `;
  if (!rows[0]) return NextResponse.json({ error: 'Presentation not found or access denied' }, { status: 403 });

  return NextResponse.json({ shareUrl: `/presentation/${presentationId}/view` });
}
