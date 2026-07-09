import type { NextRequest } from 'next/server';
import { getCurrentUserId } from './access-control';
import { getApiAccessKey } from './env';

export type ApiAccessMode = 'api-key' | 'session';

export interface ApiAccessResult {
  mode: ApiAccessMode;
  userId: string | null;
}

function getBearerToken(request: NextRequest): string | null {
  const authorization = request.headers.get('authorization');
  if (!authorization) return null;

  const [scheme, token] = authorization.split(' ', 2);
  if (scheme?.toLowerCase() !== 'bearer' || !token?.trim()) return null;
  return token.trim();
}

function getPresentedApiKey(request: NextRequest): string | null {
  const headerKey = request.headers.get('x-api-key')?.trim();
  if (headerKey) return headerKey;
  return getBearerToken(request);
}

export function isApiKeyAuthorized(request: NextRequest): boolean {
  const configuredKey = getApiAccessKey();
  if (!configuredKey) return false;

  const presentedKey = getPresentedApiKey(request);
  return presentedKey === configuredKey;
}

export async function getApiAccess(request: NextRequest): Promise<ApiAccessResult | null> {
  if (isApiKeyAuthorized(request)) {
    return { mode: 'api-key', userId: null };
  }

  const userId = await getCurrentUserId();
  if (!userId) {
    if (process.env.NODE_ENV === 'development') {
      return { mode: 'session', userId: 'dev-user-id' };
    }
    return null;
  }
  return { mode: 'session', userId };
}

