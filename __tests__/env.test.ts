import { describe, expect, it, vi } from 'vitest';

function stubRequiredEnv() {
  vi.stubEnv('OPENAI_API_KEY', 'sk-test');
  vi.stubEnv('DATABASE_URL', 'postgresql://user:pass@localhost/db');
  vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('NEXTAUTH_SECRET', 'secret');
}

describe('runtime env validation', () => {
  it('loads required variables when present', async () => {
    vi.resetModules();
    stubRequiredEnv();
    vi.stubEnv('NEXTAUTH_URL', 'http://localhost:3000');
    vi.stubEnv('NEXT_PUBLIC_APP_NAME', 'Test App');
    vi.stubEnv('TRUST_PROXY_HEADERS', 'true');

    const { env, getOpenAIApiKey } = await import('@/lib/env');

    expect(getOpenAIApiKey()).toBe('sk-test');
    expect(env.TRUST_PROXY_HEADERS).toBe(true);
  });

  it('throws early when a required env var is missing', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('DATABASE_URL', 'postgresql://user:pass@localhost/db');
    vi.stubEnv('GOOGLE_CLIENT_ID', 'client-id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'client-secret');
    await expect(import('@/lib/env')).rejects.toThrow('Missing required server environment variable: NEXTAUTH_SECRET');
  });


  it('loads base env without optional provider variables', async () => {
    vi.resetModules();
    stubRequiredEnv();

    const { env } = await import('@/lib/env');

    expect(env.NEXTAUTH_SECRET).toBe('secret');
  });
});
