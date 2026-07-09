import { getOpenAIClient } from './openai';

interface StructuredResponseText {
  text?: string;
}

interface StructuredResponseContent {
  content?: StructuredResponseText[];
}

interface StructuredResponse {
  output_text?: string;
  output?: StructuredResponseContent[];
}

// Global style is placed FIRST so the image model treats it as the primary constraint.
// The slide-specific prompt only describes content/composition, never style or colours.
const IMAGE_PROMPT_WRAPPER = (
  imagePrompt: string,
  attempt: number,
  globalStyle?: string,
): string => {
  const styleBlock = globalStyle
    ? `MANDATORY VISUAL STYLE — you MUST apply this to every slide with NO deviation in rendering technique, colour family, or artistic style:\n${globalStyle}\n\n`
    : '';

  return `${styleBlock}SLIDE CONTENT to render in the above style:\n${imagePrompt}

Technical requirements:
- Output size: 1792x1024 pixels, 16:9 landscape
- All text rendered in the image must be large, bold, and high-contrast — clearly legible at presentation scale
- If the content is Thai, render Thai characters correctly with proper diacritics and no garbled glyphs
- Keep all text fully within the frame; do not crop any text at edges
- Avoid overlapping text elements${attempt > 1 ? '\n- Previous attempt had readability issues — use larger text and stronger contrast this time' : ''}`;
};

function detectLanguageHint(text: string): 'thai' | 'english' {
  return /[฀-๿]/.test(text) ? 'thai' : 'english';
}

async function assessImageReadability(
  imageBase64: string,
  language: 'thai' | 'english',
  openaiApiKey?: string,
): Promise<{ passed: boolean; score: number }> {
  const schema = {
    type: 'object' as const,
    properties: {
      score: { type: 'number' as const },
      passed: { type: 'boolean' as const },
    },
    required: ['score', 'passed'],
    additionalProperties: false,
  };

  try {
    const request = {
      model: 'gpt-4.1-mini',
      input: [
        {
          role: 'user',
          content: [
            {
              type: 'input_text',
              text: `Assess slide text readability. Language should be ${language}. Return JSON only. passed=true when text is clearly readable and not garbled, with score 0-100.`,
            },
            {
              type: 'input_image',
              image_url: `data:image/png;base64,${imageBase64}`,
            },
          ],
        },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'readability_assessment',
          strict: true,
          schema,
        },
      },
    } as unknown as Parameters<ReturnType<typeof getOpenAIClient>['responses']['create']>[0];

    const response = await getOpenAIClient(openaiApiKey).responses.create(request) as StructuredResponse;

    const outputText =
      typeof response.output_text === 'string'
        ? response.output_text
        : response.output?.[0]?.content?.[0]?.text ?? '';

    if (!outputText) return { passed: true, score: 80 };
    const parsed = JSON.parse(outputText) as { score: number; passed: boolean };
    return {
      passed: Boolean(parsed.passed) && parsed.score >= 70,
      score: parsed.score,
    };
  } catch {
    return { passed: true, score: 80 };
  }
}

export async function generateSlideImage(
  imagePrompt: string,
  imageModel: string = 'gpt-image-2',
  globalStyle?: string,
  openaiApiKey?: string,
): Promise<{ imageBase64: string }> {
  const language = detectLanguageHint(imagePrompt);
  let bestImage = '';
  let bestScore = -1;
  const quality = 'low';
  const autoRetry = true;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const enhancedPrompt = IMAGE_PROMPT_WRAPPER(imagePrompt, attempt, globalStyle);

    const response = await getOpenAIClient(openaiApiKey).images.generate({
      model: imageModel,
      prompt: enhancedPrompt,
      n: 1,
      size: '1792x1024',
      quality,
    });

    const b64 = response.data?.[0]?.b64_json as string | undefined;
    if (!b64) continue;

    const assessment = autoRetry
      ? await assessImageReadability(b64, language, openaiApiKey)
      : { passed: true, score: 100 };

    if (assessment.score > bestScore) {
      bestScore = assessment.score;
      bestImage = b64;
    }
    if (assessment.passed) {
      return { imageBase64: b64 };
    }
  }

  if (!bestImage) {
    throw new Error('No image data returned from image generation API after retries');
  }

  return { imageBase64: bestImage };
}
