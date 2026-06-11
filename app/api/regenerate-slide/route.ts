import { NextRequest } from 'next/server';
import { generateSlideImage } from '@/lib/image-generator';
import { buildPptx } from '@/lib/ppt-generator';
import { bufferToBase64, sanitizeFileName } from '@/lib/file-utils';
import { VALID_IMAGE_MODEL_IDS, DEFAULT_IMAGE_MODEL_ID } from '@/lib/models';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 120;

interface RegenerateSlide {
  slideNumber: number;
  slideType?: string;
  title: string;
  bulletPoints: string[];
  imageBase64: string;
  speakerNotes?: string;
}

interface RegenerateRequest {
  slideNumber: number;
  imagePrompt: string;
  imageModel?: string;
  visualStyle?: string;
  presentationTitle: string;
  slides: RegenerateSlide[];
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`regen:${ip}`, 20, 10 * 60 * 1000);
  if (!rl.ok) {
    return Response.json(
      { error: `เกินขีดจำกัด ${rl.limit} ครั้ง/10 นาที กรุณารอ ${rl.retryAfterSec} วินาที` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } },
    );
  }

  let body: RegenerateRequest;
  try {
    body = await request.json();
  } catch (error) {
    console.error('JSON Parse Error in regenerate-slide:', error);
    const errMsg = error instanceof Error ? error.message : String(error);
    return Response.json({ error: `Invalid JSON body: ${errMsg}` }, { status: 400 });
  }

  if (!body?.presentationTitle || typeof body.presentationTitle !== 'string') {
    return Response.json({ error: 'presentationTitle is required' }, { status: 400 });
  }
  if (!body?.imagePrompt || typeof body.imagePrompt !== 'string') {
    return Response.json({ error: 'imagePrompt is required' }, { status: 400 });
  }
  if (!Array.isArray(body.slides) || body.slides.length === 0) {
    return Response.json({ error: 'slides are required' }, { status: 400 });
  }

  const slideNumber = Number(body.slideNumber);
  if (!Number.isFinite(slideNumber)) {
    return Response.json({ error: 'slideNumber must be a number' }, { status: 400 });
  }

  const imageModel =
    typeof body.imageModel === 'string' && VALID_IMAGE_MODEL_IDS.includes(body.imageModel)
      ? body.imageModel
      : DEFAULT_IMAGE_MODEL_ID;



  const targetIndex = body.slides.findIndex((s) => s.slideNumber === slideNumber);
  if (targetIndex < 0) {
    return Response.json({ error: 'slideNumber not found in slides' }, { status: 400 });
  }

  try {
    const visualStyle = typeof body.visualStyle === 'string' ? body.visualStyle : undefined;

    const regenerated = await generateSlideImage(
      body.imagePrompt,
      imageModel,
      visualStyle,
    );
    const regeneratedImage = regenerated.imageBase64;

    // Build image-only PPTX (text is baked into the AI-generated images)
    const updatedSlides = body.slides
      .slice()
      .sort((a, b) => a.slideNumber - b.slideNumber)
      .map((s) => ({
        imageBase64: s.slideNumber === slideNumber ? regeneratedImage : s.imageBase64,
        speakerNotes: typeof s.speakerNotes === 'string' ? s.speakerNotes : undefined,
      }));

    const pptxBuffer = await buildPptx(body.presentationTitle, updatedSlides);
    const pptxBase64 = await bufferToBase64(pptxBuffer);
    const fileName = `${sanitizeFileName(body.presentationTitle)}.pptx`;

    return Response.json({
      slideNumber,
      imageBase64: regeneratedImage,
      pptxBase64,
      fileName,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to regenerate slide';
    return Response.json({ error: message }, { status: 500 });
  }
}
