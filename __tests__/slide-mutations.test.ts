import { describe, expect, it } from 'vitest';
import { insertSlideCandidate, renumberSlides } from '@/lib/slide-mutations';
import type { SlidePreview } from '@/types';

function slide(slideNumber: number, title = `Slide ${slideNumber}`): SlidePreview {
  return {
    slideNumber,
    slideType: 'content',
    title,
    bulletPoints: [`Point ${slideNumber}`],
    imagePrompt: `Image ${slideNumber}`,
    imageBase64: `image-${slideNumber}`,
    speakerNotes: `Notes ${slideNumber}`,
  };
}

describe('slide mutations', () => {
  it('inserts a candidate before the first slide and renumbers the deck', () => {
    const result = insertSlideCandidate([slide(1), slide(2)], slide(9, 'Inserted'), 0);

    expect(result.map(({ slideNumber, title }) => ({ slideNumber, title }))).toEqual([
      { slideNumber: 1, title: 'Inserted' },
      { slideNumber: 2, title: 'Slide 1' },
      { slideNumber: 3, title: 'Slide 2' },
    ]);
  });

  it('inserts a candidate between slides', () => {
    const result = insertSlideCandidate([slide(1), slide(2)], slide(9, 'Inserted'), 1);

    expect(result.map((item) => item.title)).toEqual(['Slide 1', 'Inserted', 'Slide 2']);
    expect(result.map((item) => item.slideNumber)).toEqual([1, 2, 3]);
  });

  it('inserts a candidate after the final slide', () => {
    const result = insertSlideCandidate([slide(1), slide(2)], slide(9, 'Inserted'), 2);

    expect(result.map((item) => item.title)).toEqual(['Slide 1', 'Slide 2', 'Inserted']);
    expect(result.map((item) => item.slideNumber)).toEqual([1, 2, 3]);
  });

  it('renumbers an arbitrary slide order without mutating its inputs', () => {
    const original = [slide(3, 'Third'), slide(1, 'First'), slide(2, 'Second')];
    const result = renumberSlides(original);

    expect(result.map(({ slideNumber, title }) => ({ slideNumber, title }))).toEqual([
      { slideNumber: 1, title: 'Third' },
      { slideNumber: 2, title: 'First' },
      { slideNumber: 3, title: 'Second' },
    ]);
    expect(original.map((item) => item.slideNumber)).toEqual([3, 1, 2]);
  });

  it('rejects insertion positions outside the deck boundaries', () => {
    expect(() => insertSlideCandidate([slide(1)], slide(2), -1)).toThrow('insertAfterSlideNumber');
    expect(() => insertSlideCandidate([slide(1)], slide(2), 2)).toThrow('insertAfterSlideNumber');
  });
});
