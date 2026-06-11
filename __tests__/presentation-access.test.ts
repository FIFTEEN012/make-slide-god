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
  title: 'Public Lesson',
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
  speaker_notes: 'เฉลย: A ครูอธิบายเพิ่มเติม',
};

function request(path: string, init?: RequestInit) {
  return new NextRequest(`http://localhost${path}`, init);
}

describe('public presentation access', () => {
  beforeEach(() => {
    sqlMock.mockReset();
    getServerSessionMock.mockReset();
    cookiesMock.mockReset();
  });

  it('returns public slides without speaker notes or share tokens to an anonymous viewer', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]).mockResolvedValueOnce([slide]);

    const response = await getPresentation(request('/api/presentation/pres-1'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isOwner).toBe(false);
    expect(body.meta).not.toHaveProperty('share_token');
    expect(body.slides[0]).not.toHaveProperty('speaker_notes');
  });

  it('keeps speaker notes available to the owner without returning share tokens', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'owner-1' } });
    sqlMock.mockResolvedValueOnce([presentation]).mockResolvedValueOnce([slide]);

    const response = await getPresentation(request('/api/presentation/pres-1'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isOwner).toBe(true);
    expect(body.meta).not.toHaveProperty('share_token');
    expect(body.slides[0].speaker_notes).toContain('เฉลย: A');
  });

  it('hides speaker notes from a signed-in viewer who is not the owner', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1' } });
    sqlMock.mockResolvedValueOnce([presentation]).mockResolvedValueOnce([slide]);

    const response = await getPresentation(request('/api/presentation/pres-1'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isOwner).toBe(false);
    expect(body.slides[0]).not.toHaveProperty('speaker_notes');
  });

  it('only allows the owner to delete a public presentation', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1' } });
    sqlMock.mockResolvedValueOnce([]);

    const response = await deletePresentation(request('/api/presentation/pres-1', { method: 'DELETE' }), routeParams);

    expect(response.status).toBe(403);
  });

  it('creates a token-free public URL for the owner', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'owner-1' } });
    sqlMock.mockResolvedValueOnce([{ id: 'pres-1' }]);

    const response = await createShareLink(request('/api/presentation/pres-1/share-token', { method: 'POST' }), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ shareUrl: '/presentation/pres-1/view' });
    expect(sqlMock).toHaveBeenCalledTimes(1);
  });
});

describe('public interactions', () => {
  beforeEach(() => {
    sqlMock.mockReset();
    getServerSessionMock.mockReset();
    cookiesMock.mockReset();
  });

  it('allows anonymous viewers to read comments', async () => {
    sqlMock
      .mockResolvedValueOnce([{ id: 'pres-1' }])
      .mockResolvedValueOnce([{ id: 'comment-1', content: 'ดีมาก' }]);

    const response = await getComments(request('/api/presentation/pres-1/comments'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body[0].content).toBe('ดีมาก');
  });

  it('requires login before writing a comment', async () => {
    getServerSessionMock.mockResolvedValue(null);

    const response = await postComment(
      request('/api/presentation/pres-1/comments', {
        method: 'POST',
        body: JSON.stringify({ slideNumber: 1, content: 'hello' }),
      }),
      routeParams,
    );

    expect(response.status).toBe(401);
  });

  it('allows a signed-in viewer to write a comment on a public presentation', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1', name: 'Viewer', image: null } });
    sqlMock.mockResolvedValueOnce([{ id: 'comment-1', content: 'hello' }]);

    const response = await postComment(
      request('/api/presentation/pres-1/comments', {
        method: 'POST',
        body: JSON.stringify({ slideNumber: 1, content: 'hello' }),
      }),
      routeParams,
    );

    expect(response.status).toBe(200);
    expect((await response.json()).content).toBe('hello');
  });

  it('allows an anonymous viewer to answer a quiz after public viewing', async () => {
    getServerSessionMock.mockResolvedValue(null);
    cookiesMock.mockResolvedValue({
      get: () => ({ value: 'quiz-viewer-1' }),
      set: vi.fn(),
    });
    sqlMock
      .mockResolvedValueOnce([{ slide_type: 'quiz', speaker_notes: 'เฉลย: A คำอธิบาย' }])
      .mockResolvedValueOnce([]);

    const response = await postQuizAnswer(
      request('/api/presentation/pres-1/quiz-response', {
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
    sqlMock.mockResolvedValueOnce([{ user_id: 'owner-1' }]);

    const response = await getQuizResults(request('/api/presentation/pres-1/quiz-response'), routeParams);

    expect(response.status).toBe(403);
  });
});
