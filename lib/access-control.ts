import { getServerSession } from 'next-auth';
import type { NextRequest } from 'next/server';
import { authOptions } from './auth';
import { sql } from './db';

type Row = Record<string, unknown>;

export type PresentationAccessMode = 'owner' | 'token';

export interface PresentationRecord extends Row {
  id: string;
  title: string;
  slide_count: number;
  visual_style: string;
  share_token: string | null;
  user_id: string;
}

export interface PresentationAccessResult {
  presentation: PresentationRecord;
  accessMode: PresentationAccessMode;
  userId: string | null;
  isOwner: boolean;
}

export async function getCurrentUserId(): Promise<string | null> {
  const user = await getCurrentUser();
  return user?.id ?? null;
}

export async function getCurrentUser() {
  const session = await getServerSession(authOptions);
  return session?.user ?? null;
}

function withoutSpeakerNotes(slide: Row): Row {
  const publicSlide = { ...slide };
  delete publicSlide.speaker_notes;
  return publicSlide;
}

export function buildPresentationView(
  presentation: PresentationRecord,
  slides: Row[],
  accessMode: PresentationAccessMode,
) {
  const isOwner = accessMode === 'owner';
  return {
    meta: {
      id: presentation.id,
      title: presentation.title,
      slide_count: presentation.slide_count,
      visual_style: presentation.visual_style,
    },
    slides: isOwner ? slides : slides.map(withoutSpeakerNotes),
    isOwner,
    accessMode,
  };
}

export async function getPresentationById(
  presentationId: string,
): Promise<PresentationRecord | null> {
  const rows = await sql`
    SELECT id, title, slide_count, visual_style, share_token, user_id
    FROM presentations
    WHERE id = ${presentationId}
  ` as PresentationRecord[];
  return rows[0] ?? null;
}

export function getShareTokenFromRequest(request: NextRequest): string | null {
  const token = request.nextUrl.searchParams.get('token');
  if (!token) return null;
  const trimmed = token.trim();
  return trimmed || null;
}

export async function requirePresentationAccess(
  request: NextRequest,
  presentationId: string,
): Promise<PresentationAccessResult | null> {
  const presentation = await getPresentationById(presentationId);
  if (!presentation) return null;

  const userId = await getCurrentUserId();
  if (userId && userId === presentation.user_id) {
    return {
      presentation,
      accessMode: 'owner',
      userId,
      isOwner: true,
    };
  }

  const token = getShareTokenFromRequest(request);
  if (token && presentation.share_token && token === presentation.share_token) {
    return {
      presentation,
      accessMode: 'token',
      userId,
      isOwner: false,
    };
  }

  return null;
}

export async function requirePresentationOwner(
  presentationId: string,
): Promise<PresentationRecord | null> {
  const presentation = await getPresentationById(presentationId);
  if (!presentation) return null;
  const userId = await getCurrentUserId();
  if (!userId || userId !== presentation.user_id) return null;
  return presentation;
}
