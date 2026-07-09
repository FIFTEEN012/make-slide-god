import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { sqlMock, getServerSessionMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getServerSessionMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ sql: sqlMock }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next-auth', () => ({ getServerSession: getServerSessionMock }));

import {
  buildPresentationView,
  getPresentationById,
  getShareTokenFromRequest,
  requirePresentationAccess,
  requirePresentationOwner,
} from '@/lib/access-control';

const presentation = {
  id: 'pres-1',
  title: 'Lesson',
  slide_count: 2,
  visual_style: 'clean',
  share_token: 'token-123',
  user_id: 'owner-1',
};

const slide = {
  id: 'slide-1',
  slide_number: 1,
  title: 'Intro',
  speaker_notes: 'secret notes',
};

function request(path: string) {
  return new NextRequest(`http://localhost${path}`);
}

describe('access control helpers', () => {
  beforeEach(() => {
    sqlMock.mockReset();
    getServerSessionMock.mockReset();
  });

  it('builds owner and token views with the correct note exposure', () => {
    const ownerView = buildPresentationView(presentation, [slide], 'owner');
    const tokenView = buildPresentationView(presentation, [slide], 'token');

    expect(ownerView.isOwner).toBe(true);
    expect(ownerView.slides[0]).toHaveProperty('speaker_notes');
    expect(tokenView.isOwner).toBe(false);
    expect(tokenView.slides[0]).not.toHaveProperty('speaker_notes');
  });

  it('reads presentation ids and share tokens from the request', () => {
    const url = request('/api/presentation/pres-1?token=share-abc');
    expect(getShareTokenFromRequest(url)).toBe('share-abc');
  });

  it('loads a presentation by id', async () => {
    sqlMock.mockResolvedValueOnce([presentation]);
    const result = await getPresentationById('pres-1');

    expect(result).toEqual(presentation);
  });

  it('requires the owner session for owner-only routes', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'viewer-1' } });
    sqlMock.mockResolvedValueOnce([presentation]);

    await expect(requirePresentationOwner('pres-1')).resolves.toBeNull();
  });

  it('allows access with a valid share token', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]);

    const result = await requirePresentationAccess(request('/api/presentation/pres-1?token=token-123'), 'pres-1');

    expect(result?.accessMode).toBe('token');
    expect(result?.isOwner).toBe(false);
  });

  it('denies access without a token or owner session', async () => {
    getServerSessionMock.mockResolvedValue(null);
    sqlMock.mockResolvedValueOnce([presentation]);

    const result = await requirePresentationAccess(request('/api/presentation/pres-1'), 'pres-1');

    expect(result).toBeNull();
  });
});
