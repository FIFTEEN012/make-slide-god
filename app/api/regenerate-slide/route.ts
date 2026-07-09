import { NextRequest } from 'next/server';
import { getApiAccess } from '@/lib/api-auth';
import { planContextualSlide } from '@/lib/contextual-slide';
import { bufferToBase64, sanitizeFileName } from '@/lib/file-utils';
import { generateSlideImage } from '@/lib/image-generator';
import { VALID_IMAGE_MODEL_IDS, DEFAULT_IMAGE_MODEL_ID } from '@/lib/models';
import { buildPptx } from '@/lib/ppt-generator';
import { getRequestOpenAIApiKey } from '@/lib/request-openai';
import {
  ensurePositiveInteger,
  normalizeContextualInsertRequest,
  normalizeImagePrompt,
  normalizePresentationTitle,
  normalizeSlides,
  normalizeVisualStyle,
  ValidationError,
} from '@/lib/presentation-validation';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const action = body.action;
  if (action !== undefined && action !== 'regenerate-image' && action !== 'insert-contextual') {
    return Response.json({ error: 'Unsupported regenerate slide action' }, { status: 400 });
  }

  const isContextualInsert = action === 'insert-contextual';
  const ip = getClientIp(request);
  const rl = checkRateLimit(
    `${isContextualInsert ? 'contextual-insert' : 'regen'}:${ip}`,
    isContextualInsert ? 10 : 20,
    10 * 60 * 1000,
  );
  if (!rl.ok) {
    return Response.json(
      { error: `Rate limit exceeded: ${rl.limit} requests / 10 minutes. Retry in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  const access = await getApiAccess(request);
  if (!access) {
    return Response.json(
      { error: 'Unauthorized. Sign in or provide x-api-key / Authorization: Bearer <API_ACCESS_KEY>.' },
      { status: 401 },
    );
  }

  try {
    const openaiApiKey = getRequestOpenAIApiKey(request, body);
    if (isContextualInsert) {
      const input = normalizeContextualInsertRequest(body);
      const planned = await planContextualSlide({
        ...input,
        openaiApiKey,
      });
      const generated = await generateSlideImage(
        planned.imagePrompt,
        input.imageModel,
        input.visualStyle || undefined,
        openaiApiKey,
      );

      return Response.json({
        candidate: {
          ...planned,
          imageBase64: generated.imageBase64,
        },
        insertAfterSlideNumber: input.insertAfterSlideNumber,
      });
    }

    const presentationTitle = normalizePresentationTitle(body.presentationTitle);
    const imagePrompt = normalizeImagePrompt(body.imagePrompt);
    const slides = normalizeSlides(body.slides);
    const slideNumber = ensurePositiveInteger(body.slideNumber, 'slideNumber');
    const visualStyle = normalizeVisualStyle(body.visualStyle);
    const imageModel =
      typeof body.imageModel === 'string' && VALID_IMAGE_MODEL_IDS.includes(body.imageModel)
        ? body.imageModel
        : DEFAULT_IMAGE_MODEL_ID;

    if (!slides.some((slide) => slide.slideNumber === slideNumber)) {
      return Response.json({ error: 'slideNumber not found in slides' }, { status: 400 });
    }

    const regenerated = await generateSlideImage(
      imagePrompt,
      imageModel,
      visualStyle || undefined,
      openaiApiKey,
    );

    const updatedSlides = slides
      .slice()
      .sort((a, b) => a.slideNumber - b.slideNumber)
      .map((slide) => ({
        imageBase64: slide.slideNumber === slideNumber ? regenerated.imageBase64 : slide.imageBase64,
        slideType: slide.slideType,
        title: slide.title,
        bulletPoints: slide.bulletPoints,
        speakerNotes: slide.speakerNotes,
      }));

    const pptxBuffer = await buildPptx(presentationTitle, updatedSlides);
    const pptxBase64 = await bufferToBase64(pptxBuffer);
    const fileName = `${sanitizeFileName(presentationTitle)}.pptx`;

    return Response.json({
      slideNumber,
      imageBase64: regenerated.imageBase64,
      pptxBase64,
      fileName,
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : 'Failed to regenerate slide';
    return Response.json({ error: message }, { status: 500 });
  }
}
