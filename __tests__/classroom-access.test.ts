import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { sqlMock, getServerSessionMock } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getServerSessionMock: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ sql: sqlMock }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next-auth', () => ({ getServerSession: getServerSessionMock }));

import { GET as getClassrooms } from '@/app/api/classroom/route';
import { GET as getClassroom } from '@/app/api/classroom/[id]/route';

const routeParams = { params: Promise.resolve({ id: 'room-1' }) };
const classroom = {
  id: 'room-1',
  name: 'Science',
  invite_code: 'JOINME',
  teacher_id: 'teacher-1',
};
const shared = [{
  presentation_id: 'pres-1',
  shared_at: '2026-05-26',
  id: 'pres-1',
  title: 'Lesson',
  slide_count: 5,
}];

function request(path: string) {
  return new NextRequest(`http://localhost${path}`);
}

describe('classroom access', () => {
  beforeEach(() => {
    sqlMock.mockReset();
    getServerSessionMock.mockReset();
  });

  it('returns teacher-only details including invite code and members', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'teacher-1' } });
    sqlMock
      .mockResolvedValueOnce([classroom])
      .mockResolvedValueOnce([{ user_id: 'student-1', role: 'student' }])
      .mockResolvedValueOnce(shared);

    const response = await getClassroom(request('/api/classroom/room-1'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isTeacher).toBe(true);
    expect(body.classroom.invite_code).toBe('JOINME');
    expect(body.members).toHaveLength(1);
  });

  it('returns shared lessons to a member while hiding invite code and members', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'student-1' } });
    sqlMock
      .mockResolvedValueOnce([classroom])
      .mockResolvedValueOnce([{ user_id: 'student-1' }])
      .mockResolvedValueOnce(shared);

    const response = await getClassroom(request('/api/classroom/room-1'), routeParams);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.isTeacher).toBe(false);
    expect(body.classroom.invite_code).toBeNull();
    expect(body.members).toEqual([]);
    expect(body.sharedPresentations).toHaveLength(1);
  });

  it('rejects authenticated users who are not classroom members', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'outsider-1' } });
    sqlMock.mockResolvedValueOnce([classroom]).mockResolvedValueOnce([]);

    const response = await getClassroom(request('/api/classroom/room-1'), routeParams);

    expect(response.status).toBe(403);
  });

  it('lists rooms the current user teaches and rooms they joined', async () => {
    getServerSessionMock.mockResolvedValue({ user: { id: 'student-1' } });
    sqlMock.mockResolvedValueOnce([
      { id: 'owned', name: 'Owned', created_at: '2026-05-26', invite_code: 'OWN123', is_teacher: true },
      { id: 'joined', name: 'Joined', created_at: '2026-05-25', invite_code: null, is_teacher: false },
    ]);

    const response = await getClassrooms();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'owned', isTeacher: true, invite_code: 'OWN123' }),
      expect.objectContaining({ id: 'joined', isTeacher: false, invite_code: null }),
    ]));
  });
});
