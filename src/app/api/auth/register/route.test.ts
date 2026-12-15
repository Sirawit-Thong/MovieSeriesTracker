import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { POST } from './route';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  default: {
    user: {
      findUnique: mocks.findUnique,
      create: mocks.create,
    },
  },
}));

const originalAllowRegistration = process.env.ALLOW_REGISTRATION;

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/auth/register ALLOW_REGISTRATION flag', () => {
  beforeEach(() => {
    mocks.findUnique.mockReset();
    mocks.create.mockReset();
    mocks.findUnique.mockResolvedValue(null);
    mocks.create.mockResolvedValue({
      id: 'new-user-id',
      name: 'New User',
      email: 'new@example.com',
    });
  });

  afterAll(() => {
    if (originalAllowRegistration === undefined) {
      delete process.env.ALLOW_REGISTRATION;
    } else {
      process.env.ALLOW_REGISTRATION = originalAllowRegistration;
    }
  });

  it('returns 403 and creates nothing when registration is closed, even for an invalid payload', async () => {
    process.env.ALLOW_REGISTRATION = 'false';

    const response = await POST(makeRequest({ email: 'not-an-email' }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Registration is closed',
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('creates the user when ALLOW_REGISTRATION is unset (default open)', async () => {
    delete process.env.ALLOW_REGISTRATION;

    const response = await POST(
      makeRequest({
        name: 'New User',
        email: 'new@example.com',
        password: 'password123',
      }),
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: 'new-user-id',
      name: 'New User',
      email: 'new@example.com',
    });
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
});
