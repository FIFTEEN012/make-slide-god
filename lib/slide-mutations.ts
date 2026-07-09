import type { SlidePreview } from '@/types';

export function renumberSlides(slides: readonly SlidePreview[]): SlidePreview[] {
  return slides.map((slide, index) => ({ ...slide, slideNumber: index + 1 }));
}

export function insertSlideCandidate(
  slides: readonly SlidePreview[],
  candidate: SlidePreview,
  insertAfterSlideNumber: number,
): SlidePreview[] {
  if (
    !Number.isInteger(insertAfterSlideNumber)
    || insertAfterSlideNumber < 0
    || insertAfterSlideNumber > slides.length
  ) {
    throw new RangeError('insertAfterSlideNumber is outside the deck boundaries');
  }

  const next = slides.slice();
  next.splice(insertAfterSlideNumber, 0, candidate);
  return renumberSlides(next);
}
