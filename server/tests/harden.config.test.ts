import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

describe('env validation', () => {
  it('rejects a bad value and names the variable', () => {
    const bad: [string, string][] = [
      ['NODE_ENV', 'prod'],
      ['PORT', '0'],
      ['PORT', ''],
      ['PORT', 'abc'],
      ['LOG_LEVEL', 'loud'],
      ['DB_DRIVER', 'postgres'],
      ['BACKUP_DAYS', '-1'],
      ['BACKUP_DAYS', '1.5'],
      ['HTTPS_ONLY', 'yes'],
      ['TRUST_PROXY_HOPS', '-1'],
      ['TRUST_PROXY_HOPS', 'true'],
      ['HOUSEKEEPER_PIN', '12a4'],
    ];
    for (const [name, value] of bad)
      expect(() => loadConfig({ [name]: value }), `${name}=${value}`).toThrow(name);
  });

  it('does not repeat a rejected PIN in the error', () => {
    expect(() => loadConfig({ ADMIN_PIN: '98765' })).toThrow(/^(?![\s\S]*98765)/);
  });

  it('keeps the safe defaults for what docker compose passes empty', () => {
    expect(loadConfig({})).toMatchObject({
      NODE_ENV: 'development',
      BACKUP_DAYS: 30,
      TRUST_PROXY_HOPS: 0,
      httpsOnly: false,
    });
    expect(loadConfig({ TRUST_PROXY_HOPS: '', ADMIN_PIN: '' }).TRUST_PROXY_HOPS).toBe(0);
    expect(loadConfig({ BACKUP_DAYS: '0' }).BACKUP_DAYS).toBe(0);
  });

  it.fails('#241: an empty BACKUP_DAYS means unset, not "daily copies off"', () => {
    expect(loadConfig({ BACKUP_DAYS: '' }).BACKUP_DAYS).toBe(30);
  });
});
