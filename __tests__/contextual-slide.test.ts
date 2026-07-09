import { beforeEach, describe, expect, it, vi } from 'vitest';

const { responsesCreateMock } = vi.hoisted(() => ({
  responsesCreateMock: vi.fn(),
}));

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: () => ({ responses: { create: responsesCreateMock } }),
}));

import {
  buildContextualSlideContext,
  planContextualSlide,
} from '@/lib/contextual-slide';
import type { ContextualSlideText } from '@/types';

const slides: ContextualSlideText[] = [
  {
    slideNumber: 1,
    slideType: 'cover',
    title: 'Opening',
    bulletPoints: ['Deck subtitle'],
    speakerNotes: 'Opening notes',
  },
  {
    slideNumber: 2,
    slideType: 'content',
    title: 'Before',
    bulletPoints: ['Before detail'],
    speakerNotes: 'Before notes',
  },
  {
    slideNumber: 3,
    slideType: 'summary',
    title: 'After',
    bulletPoints: ['After detail'],
    speakerNotes: 'After notes',
  },
];

describe('contextual slide planning', () => {
  beforeEach(() => responsesCreateMock.mockReset());

  it('includes the full outline and expands only adjacent slide details', () => {
    const context = buildContextualSlideContext(slides, 2);

    expect(context).toContain('1 | cover | Opening');
    expect(context).toContain('2 | content | Before');
    expect(context).toContain('3 | summary | After');
    expect(context).not.toContain('Deck subtitle');
    expect(context).toContain('Before detail');
    expect(context).toContain('Before notes');
    expect(context).toContain('After detail');
    expect(context).toContain('After notes');
  });

  it('uses a strict schema that cannot return a cover slide', async () => {
    responsesCreateMock.mockResolvedValue({
      output_text: JSON.stringify({
        slideType: 'content',
        title: 'Bridge',
        bulletPoints: ['A connective idea'],
        speakerNotes: 'Explain the bridge.',
        imagePrompt: 'A polished bridge slide',
      }),
    });

    const slidesWithIgnoredImages = slides.map((slide, index) => ({
      ...slide,
      imageBase64: index === 0 ? 'image-base64-marker' : '',
    })) as ContextualSlideText[];
    const result = await planContextualSlide({
      prompt: 'Add a bridge',
      insertAfterSlideNumber: 2,
      presentationTitle: 'Test deck',
      visualStyle: 'minimal blue',
      languageModel: 'gpt-4.1',
      slides: slidesWithIgnoredImages,
    });

    const request = responsesCreateMock.mock.calls[0][0];
    const slideTypeSchema = request.text.format.schema.properties.slideType;
    expect(slideTypeSchema.enum).not.toContain('cover');
    expect(JSON.stringify(request)).not.toContain('image-base64-marker');
    expect(result).toMatchObject({ slideNumber: 3, slideType: 'content', title: 'Bridge' });
  });
});
