import { describe, expect, it } from 'vitest';
import {
  MAX_BULLETS_PER_SLIDE,
  MAX_CONTEXTUAL_INSERT_PROMPT_CHARS,
  MAX_SLIDES,
  ValidationError,
  ensurePositiveInteger,
  normalizeCommentContent,
  normalizeContextualInsertRequest,
  normalizeDocumentContext,
  normalizePresentationTitle,
  normalizePrompt,
  normalizeSlides,
  normalizeTtsText,
  normalizeVisualStyle,
} from '@/lib/presentation-validation';

describe('presentation validation', () => {
  it('normalizes valid presentation payloads', () => {
    const slides = normalizeSlides([
      {
        slideNumber: 1,
        title: 'Intro',
        bulletPoints: ['One', 'Two'],
        slideType: 'cover',
        imageBase64: '',
      },
    ]);

    expect(slides[0]).toMatchObject({
      slideNumber: 1,
      slideType: 'cover',
      title: 'Intro',
      bulletPoints: ['One', 'Two'],
      imageBase64: '',
    });
  });

  it('defaults slide type to content and rejects oversized slide arrays', () => {
    const slides = normalizeSlides([
      {
        slideNumber: 1,
        title: 'Intro',
        bulletPoints: ['One'],
        imageBase64: '',
      },
    ]);

    expect(slides[0].slideType).toBe('content');
    expect(() => normalizeSlides(Array.from({ length: MAX_SLIDES + 1 }, (_, index) => ({
      slideNumber: index + 1,
      title: `Slide ${index + 1}`,
      bulletPoints: ['x'],
    })))).toThrow(ValidationError);
  });

  it('rejects duplicate slide numbers', () => {
    expect(() => normalizeSlides([
      { slideNumber: 1, title: 'A', bulletPoints: ['x'], imageBase64: '' },
      { slideNumber: 1, title: 'B', bulletPoints: ['y'], imageBase64: '' },
    ])).toThrow('duplicate slideNumber 1');
  });

  it('enforces max lengths for content fields', () => {
    expect(() => normalizePresentationTitle('x'.repeat(201))).toThrow('presentationTitle is too long');
    expect(() => normalizeVisualStyle('x'.repeat(501))).toThrow('visualStyle is too long');
    expect(() => normalizeCommentContent('x'.repeat(1001))).toThrow('content is too long');
    expect(() => normalizePrompt('x'.repeat(10001))).toThrow('prompt is too long');
    expect(() => normalizeDocumentContext('x'.repeat(20001))).toThrow('documentContext is too long');
    expect(() => normalizeTtsText('x'.repeat(4097))).toThrow('text is too long');
  });

  it('validates integer bounds', () => {
    expect(ensurePositiveInteger(1, 'slideNumber')).toBe(1);
    expect(() => ensurePositiveInteger(0, 'slideNumber')).toThrow('between 1 and');
    expect(() => ensurePositiveInteger(1.5, 'slideNumber')).toThrow('must be an integer');
  });

  it('exposes a useful ValidationError shape', () => {
    const error = new ValidationError('nope', 422);
    expect(error.status).toBe(422);
    expect(error.name).toBe('ValidationError');
  });

  it('keeps minimum bullets within current constraints', () => {
    const slides = normalizeSlides([
      {
        slideNumber: 1,
        title: 'Intro',
        bulletPoints: Array.from({ length: MAX_BULLETS_PER_SLIDE }, (_, index) => `Item ${index + 1}`),
        imageBase64: '',
      },
    ]);

    expect(slides[0].bulletPoints).toHaveLength(MAX_BULLETS_PER_SLIDE);
  });

  it('normalizes a contextual insertion request without image payloads', () => {
    const result = normalizeContextualInsertRequest({
      action: 'insert-contextual',
      prompt: ' Add a bridge slide ',
      insertAfterSlideNumber: 1,
      presentationTitle: 'Deck',
      visualStyle: 'clean',
      languageModel: 'gpt-4.1',
      imageModel: 'gpt-image-2',
      slides: [
        { slideNumber: 1, slideType: 'cover', title: 'Intro', bulletPoints: [], speakerNotes: 'Open' },
        { slideNumber: 2, slideType: 'summary', title: 'End', bulletPoints: ['Done'] },
      ],
    });

    expect(result.prompt).toBe('Add a bridge slide');
    expect(result.slides[0]).not.toHaveProperty('imageBase64');
  });

  it('rejects invalid contextual insertion prompts, positions, numbering, and full decks', () => {
    const valid = {
      action: 'insert-contextual' as const,
      prompt: 'Add a bridge slide',
      insertAfterSlideNumber: 1,
      presentationTitle: 'Deck',
      visualStyle: 'clean',
      languageModel: 'gpt-4.1',
      imageModel: 'gpt-image-2',
      slides: [
        { slideNumber: 1, slideType: 'cover' as const, title: 'Intro', bulletPoints: [] },
        { slideNumber: 2, slideType: 'summary' as const, title: 'End', bulletPoints: ['Done'] },
      ],
    };

    expect(() => normalizeContextualInsertRequest({ ...valid, prompt: '   ' })).toThrow('prompt is required');
    expect(() => normalizeContextualInsertRequest({
      ...valid,
      prompt: 'x'.repeat(MAX_CONTEXTUAL_INSERT_PROMPT_CHARS + 1),
    })).toThrow('prompt is too long');
    expect(() => normalizeContextualInsertRequest({ ...valid, insertAfterSlideNumber: 3 })).toThrow('insertAfterSlideNumber');
    expect(() => normalizeContextualInsertRequest({
      ...valid,
      slides: [valid.slides[0], { ...valid.slides[1], slideNumber: 1 }],
    })).toThrow('duplicate slideNumber');
    expect(() => normalizeContextualInsertRequest({
      ...valid,
      slides: [valid.slides[0], { ...valid.slides[1], slideNumber: 3 }],
    })).toThrow('numbered consecutively');
    expect(() => normalizeContextualInsertRequest({
      ...valid,
      slides: Array.from({ length: MAX_SLIDES }, (_, index) => ({
        slideNumber: index + 1,
        slideType: index === 0 ? 'cover' as const : 'content' as const,
        title: `Slide ${index + 1}`,
        bulletPoints: [],
      })),
    })).toThrow('already has 20 slides');
  });
});
