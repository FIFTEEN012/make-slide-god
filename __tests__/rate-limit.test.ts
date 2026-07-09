import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

function stubRequiredEnv() {
  vi.stubEnv('OPENAI_API_KEY', 'sk-test');
  vi.stubEnv('DATABASE_URL', 'postgresql://user:pass@localhost/db');
  vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('NEXTAUTH_SECRET', 'secret');
}

describe('rate limit utilities', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    stubRequiredEnv();
  });

  it('tracks requests per key within a window', async () => {
    const { checkRateLimit } = await import('@/lib/rate-limit');

    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const first = checkRateLimit('key-1', 2, 1_000);
    const second = checkRateLimit('key-1', 2, 1_000);
    const third = checkRateLimit('key-1', 2, 1_000);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(third.ok).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThan(0);

    vi.restoreAllMocks();
  });

  it('uses trusted proxy headers only when enabled', async () => {
    vi.stubEnv('TRUST_PROXY_HEADERS', 'true');
    const { getClientIp } = await import('@/lib/rate-limit');

    const request = new NextRequest('http://localhost/api/test', {
      headers: {
        'x-forwarded-for': '203.0.113.10, 198.51.100.4',
        'x-real-ip': '198.51.100.4',
      },
    });

    expect(getClientIp(request)).toBe('203.0.113.10');
  });

  it('falls back to local IP mode when proxy headers are disabled', async () => {
    vi.stubEnv('TRUST_PROXY_HEADERS', 'false');
    const { getClientIp } = await import('@/lib/rate-limit');

    const request = new NextRequest('http://localhost/api/test', {
      headers: {
        'x-forwarded-for': '203.0.113.10',
        'x-real-ip': '198.51.100.4',
      },
    });

    expect(getClientIp(request)).toBe('local');
  });
});
