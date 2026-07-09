import { getOpenAIClient } from './openai';

// gpt-4o-mini: cheap, fast, and supports web_search_preview tool
const SEARCH_MODEL = 'gpt-4o-mini';

interface ResponseTextPart {
  type: string;
  text?: string;
}

interface ResponseOutputItem {
  type: string;
  content?: ResponseTextPart[];
}

interface ResponsesApiResult {
  output_text?: string;
  output?: ResponseOutputItem[];
}

/**
 * Searches the web for factual information about the given topic.
 * Uses OpenAI Responses API with the built-in web_search_preview tool
 * (no extra API key required — uses the same OPENAI_API_KEY).
 *
 * Returns a research summary string, or '' if the search fails (graceful degradation).
 */
export async function researchTopic(topic: string, openaiApiKey?: string): Promise<string> {
  const prompt = `Research this presentation topic and compile accurate, factual information.

Topic: "${topic}"

Find and summarize:
1. Key concepts, definitions, and context
2. Important statistics and data points (with credible context)
3. Real-world examples or case studies
4. Current trends or recent developments

Return a well-organized research summary (300–500 words). Prioritize accuracy — only include what is well-supported by sources.`;

  try {
    const response = await getOpenAIClient(openaiApiKey).responses.create({
      model: SEARCH_MODEL,
      tools: [{ type: 'web_search_preview' }],
      input: prompt,
    }) as ResponsesApiResult;

    const text: string =
      typeof response.output_text === 'string'
        ? response.output_text
        : response.output
            ?.flatMap((o) =>
              o.type === 'message'
                ? (o.content ?? []).filter((c) => c.type === 'output_text').map((c) => c.text ?? '')
                : [],
            )
            .join('') ?? '';

    return text.trim();
  } catch (error) {
    // Research is optional — never block the presentation if search fails
    console.warn('[researcher] Web search failed, continuing without research:', error instanceof Error ? error.message : error);
    return '';
  }
}
