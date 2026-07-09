import type { SlidePreview } from '@/types';
import { upsertRecord } from '@/lib/history';

export interface ActivePresentationRecord {
  id: string;
  source: 'local' | 'cloud';
  createdAt: number;
}

export interface DeckPersistenceSnapshot {
  activeRecord: ActivePresentationRecord;
  title: string;
  visualStyle: string;
  languageModel: string;
  imageModel: string;
  slides: SlidePreview[];
  pptxBlob: Blob;
}

function serializeSlides(slides: readonly SlidePreview[]) {
  return slides.map((slide) => ({
    slideNumber: slide.slideNumber,
    slideType: slide.slideType,
    title: slide.title,
    bulletPoints: slide.bulletPoints,
    imageBase64: slide.imageBase64,
    speakerNotes: slide.speakerNotes,
  }));
}

export async function persistDeckSnapshot(
  snapshot: DeckPersistenceSnapshot,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (snapshot.activeRecord.source === 'local') {
    await upsertRecord({
      id: snapshot.activeRecord.id,
      createdAt: snapshot.activeRecord.createdAt,
      title: snapshot.title,
      slideCount: snapshot.slides.length,
      visualStyle: snapshot.visualStyle,
      languageModel: snapshot.languageModel,
      imageModel: snapshot.imageModel,
      pptxBlob: snapshot.pptxBlob,
      slides: snapshot.slides.map((slide) => ({
        slideNumber: slide.slideNumber,
        slideType: slide.slideType,
        title: slide.title,
        bulletPoints: slide.bulletPoints,
        imagePrompt: slide.imagePrompt,
        imageBase64: slide.imageBase64,
        speakerNotes: slide.speakerNotes,
      })),
    });
    return;
  }

  const response = await fetcher(`/api/presentation/${snapshot.activeRecord.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: snapshot.title,
      slides: serializeSlides(snapshot.slides),
    }),
  });
  if (!response.ok) {
    throw new Error(`Cloud save failed (${response.status})`);
  }
}
