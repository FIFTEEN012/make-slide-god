import type { NextRequest } from 'next/server';

export function getRequestOpenAIApiKey(
  request: NextRequest,
  body?: Record<string, unknown> | null,
): string | undefined {
  const headerValue = request.headers.get('x-openai-api-key')?.trim();
  if (headerValue) return headerValue;

  const bodyKey = body?.openaiApiKey;
  if (typeof bodyKey === 'string' && bodyKey.trim()) {
    return bodyKey.trim();
  }

  const snakeCaseBodyKey = body?.openai_api_key;
  if (typeof snakeCaseBodyKey === 'string' && snakeCaseBodyKey.trim()) {
    return snakeCaseBodyKey.trim();
  }

  return undefined;
}
