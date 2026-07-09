import OpenAI from 'openai';
import { getOpenAIApiKey } from './env';

export function getOpenAIClient(apiKey?: string): OpenAI {
  const resolvedApiKey = apiKey?.trim() || getOpenAIApiKey();
  if (!resolvedApiKey) {
    throw new Error(
      'Missing OpenAI API key. Provide OPENAI_API_KEY in the server environment or send x-openai-api-key / openaiApiKey in the request.',
    );
  }

  return new OpenAI({
    apiKey: resolvedApiKey,
  });
}
