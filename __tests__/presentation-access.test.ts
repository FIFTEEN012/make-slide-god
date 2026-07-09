import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { sqlMock, getServerSessionMock, cookiesMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getServerSessionMock: vi.fn(),
  cookiesMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ sql: sqlMock }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next-auth', () => ({ getServerSession: getServerSessionMock }));
vi.mock('next/headers', () => ({ cookies: cookiesMock }));

import { GET as getPresentation, DELETE as deletePresentation } from '@/app/api/presentation/[id]/route';
import { GET as getComments, POST as postComment } from '@/app/api/presentation/[id]/comments/route';
import { GET as getQuizResults, POST as postQuizAnswer } from '@/app/api/presentation/[id]/quiz-response/route';
import { POST as createShareLink } from '@/app/api/presentation/[id]/share-token/route';

const routeParams = { params: Promise.resolve({ id: 'pres-1' }) };
const presentation = {
  id: 'pres-1',
  title: 'Shared Lesson',
  slide_count: 1,
  visual_style: 'clean',
  share_token: 'secret-token',
  user_id: 'owner-1',
};
const slide = {
  id: 'slide-1',
  slide_number: 1,
  slide_type: 'quiz',
  title: 'Question',
  bullet_points: ['Question', 'A) Yes', 'B) No'],
  image_base64: 'image',
  speaker_notes: 'à¹€à¸‰à¸¥à¸¢: A à¸„à¸³à¸­à¸˜à¸´à¸šà¸²à¸¢',
};

function request(path: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  return new NextRequest(`http://localhost${path}`, init);
}

describe('presentation access control', () => {
  beforeEach(() => {
    sqlMock.mockReset();
    getServerSessionMock.mockReset();
    cookiesMock.mockReset();
  });

  it('denies anonymous access without a share token', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await getPresentation(request('/api/presentation/pres-1'), routeParams);

    expect(response.status).toBe(403);
  });

  it('denies anonymous access with an invalid share token', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await getPresentation(request('/api/presentation/pres-1?token=wrong-token'), routeParams);

    expect(response.status).toBe(403);
  });

  it('allows anonymous access with a valid share token and strips owner-only fields', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]).mockResolvedValueOnce([slide]);

    const response = await getPresentation(request('/api/presentation/pres-1?token=secret-token'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isOwner).toBe(false);
    expect(body.accessMode).toBe('token');
    expect(body.meta).not.toHaveProperty('share_token');
    expect(body.slides[0]).not.toHaveProperty('speaker_notes');
  });

  it('allows the owner to see speaker notes without returning share tokens', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'owner-1' } });
    sqlMock.mockResolvedValueOnce([presentation]).mockResolvedValueOnce([slide]);

    const response = await getPresentation(request('/api/presentation/pres-1'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isOwner).toBe(true);
    expect(body.accessMode).toBe('owner');
    expect(body.meta).not.toHaveProperty('share_token');
    expect(body.slides[0].speaker_notes).toContain('A');
  });

  it('denies a signed-in non-owner without a share token', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1' } });
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await getPresentation(request('/api/presentation/pres-1'), routeParams);

    expect(response.status).toBe(403);
  });

  it('only allows the owner to delete a presentation', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1' } });
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await deletePresentation(request('/api/presentation/pres-1', { method: 'DELETE' }), routeParams);

    expect(response.status).toBe(403);
  });

  it('returns a tokenized share URL for the owner', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'owner-1' } });
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await createShareLink(request('/api/presentation/pres-1/share-token', { method: 'POST' }), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ shareUrl: '/presentation/pres-1/view?token=secret-token' });
    expect(sqlMock).toHaveBeenCalledTimes(1);
  });
});

describe('token-gated interactions', () => {
  beforeEach(() => {
    sqlMock.mockReset();
    getServerSessionMock.mockReset();
    cookiesMock.mockReset();
  });

  it('allows a token viewer to read comments', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock
      .mockResolvedValueOnce([presentation])
      .mockResolvedValueOnce([{ id: 'comment-1', content: 'à¸”à¸µà¸¡à¸²à¸' }]);

    const response = await getComments(request('/api/presentation/pres-1/comments?token=secret-token'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body[0].content).toBe('à¸”à¸µà¸¡à¸²à¸');
  });

  it('requires login before writing a comment even with a valid token', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await postComment(
      request('/api/presentation/pres-1/comments?token=secret-token', {
        method: 'POST',
        body: JSON.stringify({ slideNumber: 1, content: 'hello' }),
      }),
      routeParams,
    );

    expect(response.status).toBe(401);
  });

  it('allows a signed-in token viewer to write a comment', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1', name: 'Viewer', image: null } });
    sqlMock
      .mockResolvedValueOnce([presentation])
      .mockResolvedValueOnce([{ id: 'comment-1', content: 'hello' }]);

    const response = await postComment(
      request('/api/presentation/pres-1/comments?token=secret-token', {
        method: 'POST',
        body: JSON.stringify({ slideNumber: 1, content: 'hello' }),
      }),
      routeParams,
    );

    expect(response.status).toBe(200);
    expect((await response.json()).content).toBe('hello');
  });

  it('allows an anonymous token viewer to answer a quiz', async () => {
    getServerSessionMock.mockResolvedValue(null);
    cookiesMock.mockResolvedValue({
      get: () => ({ value: 'quiz-viewer-1' }),
      set: vi.fn(),
    });
    sqlMock
      .mockResolvedValueOnce([presentation])
      .mockResolvedValueOnce([{ slide_type: 'quiz', speaker_notes: 'à¹€à¸‰à¸¥à¸¢: A à¸„à¸³à¸­à¸˜à¸´à¸šà¸²à¸¢' }])
      .mockResolvedValueOnce([]);

    const response = await postQuizAnswer(
      request('/api/presentation/pres-1/quiz-response?token=secret-token', {
        method: 'POST',
        body: JSON.stringify({ slideNumber: 1, answer: 'A' }),
      }),
      routeParams,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ isCorrect: true, correctAnswer: 'A' });
  });

  it('does not allow a non-owner to read quiz aggregates', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1' } });
    sqlMock.mockResolvedValueOnce([presentation]);

    const response = await getQuizResults(request('/api/presentation/pres-1/quiz-response'), routeParams);

    expect(response.status).toBe(403);
  });
});
