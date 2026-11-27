import { randomBytes, type ScryptOptions, scrypt, timingSafeEqual } from 'node:crypto';

// The defaults of Node: N = 2^14 needs 16 MiB with r = 8, under the 32 MiB that Node allows scrypt by default.
const cost = { N: 16_384, r: 8, p: 1 } as const;
const keyLength = 32;
const saltLength = 16;

/** Hashes a password with scrypt into `scrypt:N:r:p:salt:key`, the form the seeded accounts store. */
export async function hashPassword(password: string, salt: Buffer = randomBytes(saltLength)): Promise<string> {
  const key = await derive(password, salt, cost);
  return ['scrypt', cost.N, cost.r, cost.p, salt.toString('base64url'), key.toString('base64url')].join(':');
}

/**
 * Tells whether a password matches a stored hash, comparing in constant time.
 *
 * @throws {Error} When the stored hash is not of the form that `hashPassword` writes.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, key] = stored.split(':');
  if (scheme !== 'scrypt' || n === undefined || r === undefined || p === undefined || !salt || !key) {
    throw new Error('A stored password hash is not of the form scrypt:N:r:p:salt:key');
  }
  const expected = Buffer.from(key, 'base64url');
  const actual = await derive(password, Buffer.from(salt, 'base64url'), {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function derive(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}
