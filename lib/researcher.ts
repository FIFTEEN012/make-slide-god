import { openai } from './openai';

// gpt-4o-mini: cheap, fast, and supports web_search_preview tool
const SEARCH_MODEL = 'gpt-4o-mini';

/**
 * Searches the web for factual information about the given topic.
 * Uses OpenAI Responses API with the built-in web_search_preview tool
 * (no extra API key required — uses the same OPENAI_API_KEY).
 *
 * Returns a research summary string, or '' if the search fails (graceful degradation).
 */
export async function researchTopic(topic: string): Promise<string> {
  const prompt = `Research this presentation topic and compile accurate, factual information.

Topic: "${topic}"

Find and summarize:
1. Key concepts, definitions, and context
2. Important statistics and data points (with credible context)
3. Real-world examples or case studies
4. Current trends or recent developments

Return a well-organized research summary (300–500 words). Prioritize accuracy — only include what is well-supported by sources.`;

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = await (openai.responses as any).create({
      model: SEARCH_MODEL,
      tools: [{ type: 'web_search_preview' }],
      input: prompt,
    });

    const text: string =
      typeof response.output_text === 'string'
        ? response.output_text
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        : (response as any).output
            ?.flatMap((o: any) =>
              o.type === 'message'
                ? (o.content ?? []).filter((c: any) => c.type === 'output_text').map((c: any) => c.text)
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
