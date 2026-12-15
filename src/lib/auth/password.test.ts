import { describe, it, expect, beforeAll } from 'vitest';
import { hashPassword, verifyPassword } from './password';

const PASSWORD = 'correct horse battery staple';

let hashed: string;

describe('password hashing', () => {
  beforeAll(async () => {
    hashed = await hashPassword(PASSWORD);
  });

  it('verifies the correct password against the hash', async () => {
    await expect(verifyPassword(PASSWORD, hashed)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    await expect(verifyPassword('not the password', hashed)).resolves.toBe(false);
  });

  it('produces a fresh hash that differs from the first and still verifies', async () => {
    const fresh = await hashPassword(PASSWORD);

    expect(fresh).not.toBe(hashed);
    // Loose bcrypt shape only; no cost-factor pinning.
    expect(fresh).toMatch(/^\$2[aby]\$\d+\$/);
    expect(hashed).toMatch(/^\$2[aby]\$\d+\$/);
    await expect(verifyPassword(PASSWORD, fresh)).resolves.toBe(true);
  });
});
