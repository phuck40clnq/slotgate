import { describe, expect, it } from 'vitest';
import { seededAccounts } from './accounts.ts';
import { hashPassword, verifyPassword } from './password.ts';

describe('verifyPassword', () => {
  it('accepts the password that was hashed', async () => {
    const stored = await hashPassword('correct horse');

    const matches = await verifyPassword('correct horse', stored);

    expect(matches).toBe(true);
  });

  it('refuses another password', async () => {
    const stored = await hashPassword('correct horse');

    const matches = await verifyPassword('battery staple', stored);

    expect(matches).toBe(false);
  });

  it.each(['plain text', 'bcrypt:1:2:3:salt:key', 'scrypt:16384:8:1:salt'])(
    'rejects a stored hash of another form: %s',
    async (stored) => {
      const verifying = verifyPassword('any', stored);

      await expect(verifying).rejects.toThrow('scrypt:N:r:p:salt:key');
    },
  );

  it.each(seededAccounts)('matches the demo password of the README for $username', async (account) => {
    const matches = await verifyPassword(`demo-${account.username}`, account.passwordHash);

    expect(matches).toBe(true);
  });
});
