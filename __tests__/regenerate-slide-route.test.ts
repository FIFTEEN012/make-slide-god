import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  getApiAccess: vi.fn(),
  planContextualSlide: vi.fn(),
  generateSlideImage: vi.fn(),
  buildPptx: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock('@/lib/api-auth', () => ({
  getApiAccess: mocks.getApiAccess,
}));
vi.mock('@/lib/contextual-slide', () => ({
  planContextualSlide: mocks.planContextualSlide,
}));
vi.mock('@/lib/image-generator', () => ({
  generateSlideImage: mocks.generateSlideImage,
}));
vi.mock('@/lib/ppt-generator', () => ({
  buildPptx: mocks.buildPptx,
}));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: mocks.checkRateLimit,
  getClientIp: () => 'client-key',
}));

import { POST } from '@/app/api/regenerate-slide/route';

function request(body: unknown) {
  return new NextRequest('http://localhost/api/regenerate-slide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const contextualBody = {
  action: 'insert-contextual',
  prompt: 'Add a transition',
  insertAfterSlideNumber: 1,
  presentationTitle: 'Deck',
  visualStyle: 'minimal blue',
  languageModel: 'gpt-4.1',
  imageModel: 'gpt-image-2',
  slides: [
    { slideNumber: 1, slideType: 'cover', title: 'Opening', bulletPoints: ['Start'] },
    { slideNumber: 2, slideType: 'summary', title: 'Ending', bulletPoints: ['Finish'] },
  ],
};

describe('/api/regenerate-slide', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getApiAccess.mockResolvedValue({ mode: 'session', userId: 'user-1' });
    mocks.checkRateLimit.mockReturnValue({
      ok: true,
      limit: 10,
      remaining: 9,
      retryAfterSec: 0,
    });
    mocks.planContextualSlide.mockResolvedValue({
      slideNumber: 2,
      slideType: 'content',
      title: 'Transition',
      bulletPoints: ['Connect the ideas'],
      speakerNotes: 'Explain the connection.',
      imagePrompt: 'A polished transition slide',
    });
    mocks.generateSlideImage.mockResolvedValue({ imageBase64: 'candidate-image' });
    mocks.buildPptx.mockResolvedValue(Buffer.from('pptx'));
  });

  it('preserves the legacy regenerate-image response when action is omitted', async () => {
    const response = await POST(request({
      slideNumber: 1,
      imagePrompt: 'New image',
      imageModel: 'gpt-image-2',
      visualStyle: 'minimal',
      presentationTitle: 'Deck',
      slides: [{
        slideNumber: 1,
        slideType: 'content',
        title: 'One',
        bulletPoints: ['Point'],
        imageBase64: 'old-image',
      }],
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ slideNumber: 1, imageBase64: 'candidate-image', fileName: 'Deck.pptx' });
    expect(body.pptxBase64).toBeTruthy();
    expect(mocks.checkRateLimit).toHaveBeenCalledWith('regen:client-key', 20, 600_000);
  });

  it('generates a contextual candidate without rebuilding the deck', async () => {
    const response = await POST(request(contextualBody));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      candidate: {
        slideNumber: 2,
        slideType: 'content',
        title: 'Transition',
        bulletPoints: ['Connect the ideas'],
        speakerNotes: 'Explain the connection.',
        imagePrompt: 'A polished transition slide',
        imageBase64: 'candidate-image',
      },
      insertAfterSlideNumber: 1,
    });
    expect(mocks.checkRateLimit).toHaveBeenCalledWith('contextual-insert:client-key', 10, 600_000);
    expect(mocks.buildPptx).not.toHaveBeenCalled();
  });

  it('rejects unknown actions before generation', async () => {
    const response = await POST(request({ ...contextualBody, action: 'unknown' }));

    expect(response.status).toBe(400);
    expect(mocks.planContextualSlide).not.toHaveBeenCalled();
    expect(mocks.generateSlideImage).not.toHaveBeenCalled();
  });

  it('returns the contextual rate limit with Retry-After', async () => {
    mocks.checkRateLimit.mockReturnValue({
      ok: false,
      limit: 10,
      remaining: 0,
      retryAfterSec: 42,
    });

    const response = await POST(request(contextualBody));

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('42');
  });

  it('requires session or API key access before generation', async () => {
    mocks.getApiAccess.mockResolvedValue(null);

    const response = await POST(request(contextualBody));
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toMatchObject({ error: expect.stringContaining('Unauthorized') });
    expect(mocks.planContextualSlide).not.toHaveBeenCalled();
    expect(mocks.generateSlideImage).not.toHaveBeenCalled();
  });

  it('does not return a partial candidate when planning fails', async () => {
    mocks.planContextualSlide.mockRejectedValue(new Error('planner failed'));

    const response = await POST(request(contextualBody));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: 'planner failed' });
    expect(mocks.generateSlideImage).not.toHaveBeenCalled();
  });

  it('does not return a partial candidate when image generation fails', async () => {
    mocks.generateSlideImage.mockRejectedValue(new Error('image failed'));

    const response = await POST(request(contextualBody));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: 'image failed' });
  });
});
