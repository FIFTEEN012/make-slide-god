import type {
  ContextualSlideText,
  PresentationPlan,
  RegenerateSlideRequest,
  SlidePreview,
  SlideType,
} from '@/types';
import {
  VALID_IMAGE_MODEL_IDS,
  VALID_LANGUAGE_MODEL_IDS,
} from '@/lib/models';

export const MAX_PROMPT_CHARS = 10_000;
export const MAX_CONTEXTUAL_INSERT_PROMPT_CHARS = 500;
export const MAX_DOCUMENT_CONTEXT_CHARS = 20_000;
export const MAX_TEXT_TO_SPEECH_CHARS = 4_096;
export const MAX_PRESENTATION_TITLE_CHARS = 200;
export const MAX_VISUAL_STYLE_CHARS = 500;
export const MAX_SLIDES = 20;
export const MAX_BULLETS_PER_SLIDE = 8;
export const MAX_BULLET_CHARS = 300;
export const MAX_SPEAKER_NOTES_CHARS = 2_000;
export const MAX_IMAGE_PROMPT_CHARS = 2_000;
export const MAX_IMAGE_BASE64_CHARS = 8_000_000;
export const MAX_COMMENT_CHARS = 1_000;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

const SLIDE_TYPES: ReadonlySet<SlideType> = new Set([
  'cover',
  'section',
  'content',
  'quote',
  'statistic',
  'steps',
  'comparison',
  'visual',
  'summary',
  'quiz',
]);

export class ValidationError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ValidationError';
    this.status = status;
  }
}

export interface NormalizedSlideInput {
  slideNumber: number;
  slideType: SlideType;
  title: string;
  bulletPoints: string[];
  imageBase64: string;
  imagePrompt?: string;
  speakerNotes?: string;
}

function ensureObject(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${name} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function ensureString(
  value: unknown,
  name: string,
  maxChars: number,
  options?: { allowEmpty?: boolean; trim?: boolean },
): string {
  if (typeof value !== 'string') {
    throw new ValidationError(`${name} must be a string`);
  }
  const next = options?.trim === false ? value : value.trim();
  if (!options?.allowEmpty && !next) {
    throw new ValidationError(`${name} is required`);
  }
  if (next.length > maxChars) {
    throw new ValidationError(`${name} is too long (max ${maxChars} chars)`);
  }
  return next;
}

export function ensureOptionalString(
  value: unknown,
  name: string,
  maxChars: number,
): string | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'string') {
    throw new ValidationError(`${name} must be a string`);
  }
  const next = value.trim();
  if (next.length > maxChars) {
    throw new ValidationError(`${name} is too long (max ${maxChars} chars)`);
  }
  return next || undefined;
}

export function ensurePositiveInteger(
  value: unknown,
  name: string,
  options?: { min?: number; max?: number },
): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new ValidationError(`${name} must be an integer`);
  }
  const min = options?.min ?? 1;
  const max = options?.max ?? Number.MAX_SAFE_INTEGER;
  if (value < min || value > max) {
    throw new ValidationError(`${name} must be between ${min} and ${max}`);
  }
  return value;
}

function ensureSlideType(value: unknown, name: string): SlideType {
  if (typeof value !== 'string' || !SLIDE_TYPES.has(value as SlideType)) {
    throw new ValidationError(`${name} must be a valid slide type`);
  }
  return value as SlideType;
}

function ensureStringArray(
  value: unknown,
  name: string,
  maxItems: number,
  maxChars: number,
): string[] {
  if (!Array.isArray(value)) {
    throw new ValidationError(`${name} must be an array`);
  }
  if (value.length > maxItems) {
    throw new ValidationError(`${name} has too many items (max ${maxItems})`);
  }
  return value.map((item, index) => ensureString(item, `${name}[${index}]`, maxChars));
}

export function normalizeSlideInput(value: unknown, index?: number): NormalizedSlideInput {
  const row = ensureObject(value, index === undefined ? 'slide' : `slides[${index}]`);
  const slideNumber = ensurePositiveInteger(
    row.slideNumber,
    index === undefined ? 'slideNumber' : `slides[${index}].slideNumber`,
    { min: 1, max: MAX_SLIDES },
  );
  const slideType = ensureSlideType(
    row.slideType ?? 'content',
    index === undefined ? 'slideType' : `slides[${index}].slideType`,
  );
  const title = ensureString(
    row.title ?? '',
    index === undefined ? 'title' : `slides[${index}].title`,
    MAX_PRESENTATION_TITLE_CHARS,
  );
  const bulletPoints = ensureStringArray(
    row.bulletPoints ?? [],
    index === undefined ? 'bulletPoints' : `slides[${index}].bulletPoints`,
    MAX_BULLETS_PER_SLIDE,
    MAX_BULLET_CHARS,
  );
  const imageBase64 = ensureOptionalString(
    row.imageBase64 ?? '',
    index === undefined ? 'imageBase64' : `slides[${index}].imageBase64`,
    MAX_IMAGE_BASE64_CHARS,
  ) ?? '';
  const imagePrompt = ensureOptionalString(
    row.imagePrompt,
    index === undefined ? 'imagePrompt' : `slides[${index}].imagePrompt`,
    MAX_IMAGE_PROMPT_CHARS,
  );
  const speakerNotes = ensureOptionalString(
    row.speakerNotes,
    index === undefined ? 'speakerNotes' : `slides[${index}].speakerNotes`,
    MAX_SPEAKER_NOTES_CHARS,
  );

  return {
    slideNumber,
    slideType,
    title,
    bulletPoints,
    imageBase64,
    imagePrompt,
    speakerNotes,
  };
}

export function normalizeSlides(value: unknown, name = 'slides'): NormalizedSlideInput[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ValidationError(`${name} array is required`);
  }
  if (value.length > MAX_SLIDES) {
    throw new ValidationError(`${name} has too many slides (max ${MAX_SLIDES})`);
  }

  const slides = value.map((item, index) => normalizeSlideInput(item, index));
  const seenNumbers = new Set<number>();
  for (const slide of slides) {
    if (seenNumbers.has(slide.slideNumber)) {
      throw new ValidationError(`slides contain duplicate slideNumber ${slide.slideNumber}`);
    }
    seenNumbers.add(slide.slideNumber);
  }
  return slides;
}

export function normalizePresentationTitle(value: unknown): string {
  return ensureString(value, 'presentationTitle', MAX_PRESENTATION_TITLE_CHARS);
}

export function normalizeVisualStyle(value: unknown): string {
  if (value == null) return '';
  return ensureString(value, 'visualStyle', MAX_VISUAL_STYLE_CHARS, { allowEmpty: true });
}

export function normalizeCommentContent(value: unknown): string {
  return ensureString(value, 'content', MAX_COMMENT_CHARS);
}

export function normalizePrompt(value: unknown): string {
  return ensureString(value, 'prompt', MAX_PROMPT_CHARS);
}

export function normalizeDocumentContext(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  return ensureString(value, 'documentContext', MAX_DOCUMENT_CONTEXT_CHARS);
}

export function normalizeTtsText(value: unknown): string {
  return ensureString(value, 'text', MAX_TEXT_TO_SPEECH_CHARS);
}

export function normalizeImagePrompt(value: unknown): string {
  return ensureString(value, 'imagePrompt', MAX_IMAGE_PROMPT_CHARS);
}

export function isPresentationPlan(value: unknown): value is PresentationPlan {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  if (typeof row.presentationTitle !== 'string') return false;
  if (!row.theme || typeof row.theme !== 'object') return false;
  if (!Array.isArray(row.slides) || row.slides.length === 0 || row.slides.length > MAX_SLIDES) {
    return false;
  }

  try {
    normalizeSlides(row.slides);
    return true;
  } catch {
    return false;
  }
}

export function normalizeSlidePreview(slide: SlidePreview): NormalizedSlideInput {
  return normalizeSlideInput(slide);
}

function normalizeContextualSlideText(value: unknown, index: number): ContextualSlideText {
  const row = ensureObject(value, `slides[${index}]`);
  return {
    slideNumber: ensurePositiveInteger(row.slideNumber, `slides[${index}].slideNumber`, {
      min: 1,
      max: MAX_SLIDES,
    }),
    slideType: ensureSlideType(row.slideType, `slides[${index}].slideType`),
    title: ensureString(row.title, `slides[${index}].title`, MAX_PRESENTATION_TITLE_CHARS),
    bulletPoints: ensureStringArray(
      row.bulletPoints,
      `slides[${index}].bulletPoints`,
      MAX_BULLETS_PER_SLIDE,
      MAX_BULLET_CHARS,
    ),
    speakerNotes: ensureOptionalString(
      row.speakerNotes,
      `slides[${index}].speakerNotes`,
      MAX_SPEAKER_NOTES_CHARS,
    ),
  };
}

function ensureKnownModel(value: unknown, name: string, validIds: readonly string[]): string {
  if (typeof value !== 'string' || !validIds.includes(value)) {
    throw new ValidationError(`${name} must be a supported model`);
  }
  return value;
}

export function normalizeContextualInsertRequest(
  value: unknown,
): Extract<RegenerateSlideRequest, { action: 'insert-contextual' }> {
  const row = ensureObject(value, 'request');
  const prompt = ensureString(
    row.prompt,
    'prompt',
    MAX_CONTEXTUAL_INSERT_PROMPT_CHARS,
  );

  if (!Array.isArray(row.slides) || row.slides.length === 0) {
    throw new ValidationError('slides array is required');
  }
  if (row.slides.length >= MAX_SLIDES) {
    throw new ValidationError(`deck already has ${MAX_SLIDES} slides`);
  }

  const slides = row.slides.map(normalizeContextualSlideText);
  const seen = new Set<number>();
  for (const slide of slides) {
    if (seen.has(slide.slideNumber)) {
      throw new ValidationError(`slides contain duplicate slideNumber ${slide.slideNumber}`);
    }
    seen.add(slide.slideNumber);
  }

  const sortedSlides = slides.slice().sort((a, b) => a.slideNumber - b.slideNumber);
  if (sortedSlides.some((slide, index) => slide.slideNumber !== index + 1)) {
    throw new ValidationError('slides must be numbered consecutively from 1');
  }

  return {
    action: 'insert-contextual',
    prompt,
    insertAfterSlideNumber: ensurePositiveInteger(
      row.insertAfterSlideNumber,
      'insertAfterSlideNumber',
      { min: 0, max: sortedSlides.length },
    ),
    presentationTitle: normalizePresentationTitle(row.presentationTitle),
    visualStyle: normalizeVisualStyle(row.visualStyle),
    languageModel: ensureKnownModel(
      row.languageModel,
      'languageModel',
      VALID_LANGUAGE_MODEL_IDS,
    ),
    imageModel: ensureKnownModel(row.imageModel, 'imageModel', VALID_IMAGE_MODEL_IDS),
    slides: sortedSlides,
  };
}
