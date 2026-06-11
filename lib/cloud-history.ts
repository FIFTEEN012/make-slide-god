// Cloud history sync via Neon API — silently no-ops when unauthenticated.
import type { HistorySlide } from './history';

export interface CloudPresentation {
  id: string;
  title: string;
  slide_count: number;
  visual_style: string;
  created_at: string;
}

export async function saveToCloud(data: {
  title: string;
  slideCount: number;
  visualStyle: string;
  pptxBlob: Blob;
  slides: HistorySlide[];
}): Promise<string | null> {
  try {
    const res = await fetch('/api/cloud-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: data.title,
        slideCount: data.slideCount,
        visualStyle: data.visualStyle,
        slides: data.slides.map((s) => ({
          slideNumber: s.slideNumber,
          slideType: s.slideType ?? 'content',
          title: s.title,
          bulletPoints: s.bulletPoints,
          imageBase64: s.imageBase64,
          speakerNotes: s.speakerNotes ?? null,
        })),
      }),
    });
    if (!res.ok) return null;
    const { id } = await res.json();
    return id as string;
  } catch {
    return null;
  }
}

export async function getCloudHistory(): Promise<CloudPresentation[]> {
  try {
    const res = await fetch('/api/cloud-history');
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}
