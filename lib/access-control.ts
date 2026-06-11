import { getServerSession } from 'next-auth';
import { authOptions } from './auth';
import { sql } from './db';

type Row = Record<string, unknown>;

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
  presentation: Row,
  slides: Row[],
  isOwner: boolean,
) {
  return {
    meta: {
      id: presentation.id,
      title: presentation.title,
      slide_count: presentation.slide_count,
      visual_style: presentation.visual_style,
    },
    slides: isOwner
      ? slides
      : slides.map(withoutSpeakerNotes),
    isOwner,
  };
}

