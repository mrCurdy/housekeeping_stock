import { randomBytes, scryptSync } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { hashPin, verifyPin } from '../src/auth/pins';

const NODE_ENV = process.env.NODE_ENV;
afterEach(() => {
  process.env.NODE_ENV = NODE_ENV;
});

describe('PIN hashes', () => {
  it('verifies an old 3-part hash with Node default parameters', async () => {
    const pin = '2468';
    const salt = randomBytes(16);
    const key = scryptSync(pin, salt, 32);
    const legacy = `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;

    await expect(verifyPin(pin, legacy)).resolves.toBe(true);
    await expect(verifyPin('1357', legacy)).resolves.toBe(false);
  });

  it('hashPin stores its parameters in the new 6-part format and round-trips', async () => {
    process.env.NODE_ENV = 'test';
    const hash = await hashPin('2468');

    expect(hash).toMatch(/^scrypt\$1024\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    await expect(verifyPin('2468', hash)).resolves.toBe(true);
    await expect(verifyPin('1357', hash)).resolves.toBe(false);
  });

  it('hashPin uses the production cost outside tests', async () => {
    process.env.NODE_ENV = 'production';
    const hash = await hashPin('2468');

    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    await expect(verifyPin('2468', hash)).resolves.toBe(true);
  });

  it('rejects malformed hashes instead of throwing', async () => {
    for (const hash of [
      '',
      'scrypt',
      'scrypt$abcd',
      'bcrypt$abcd$ef01',
      'scrypt$$',
      'scrypt$nothex$00',
      'scrypt$zz$00',
      'scrypt$1024$8$1$abcd',
      'scrypt$x$8$1$abcd$00',
      'scrypt$-1$8$1$abcd$00',
      'scrypt$0$8$1$abcd$00',
      'scrypt$1024$0$1$abcd$00',
      'scrypt$1024$8$0$abcd$00',
      'scrypt$1024$8$1$abcd$ff',
      'scrypt$999999999$8$1$abcd$00',
      'scrypt$1024$8$1$zz$00',
    ]) {
      await expect(verifyPin('1234', hash), hash).resolves.toBe(false);
    }
  });
});
