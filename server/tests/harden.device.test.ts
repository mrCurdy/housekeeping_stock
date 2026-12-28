import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOUSEKEEPER_PIN, setup, type TestEnv } from './helpers';

/** Hardening H11: what the server lets a browser keep on the device. */
const ANNA_PIN = '4321';

let env: TestEnv;

beforeAll(async () => {
  env = await setup();
  await env.api().post('/api/team/members').send({ name: 'Anna', pin: ANNA_PIN }).expect(201);
});

afterAll(async () => {
  await env.cleanup();
});

describe('HTTP cache of signed-in answers', () => {
  const cases: [string, () => string][] = [
    ['/api/auth/me', () => ANNA_PIN],
    ['/api/me/day', () => ANNA_PIN],
    ['/api/me/guide-reads', () => ANNA_PIN],
    ['/api/guides', () => HOUSEKEEPER_PIN],
    ['/api/auth/default-pins', () => '1234'],
    ['/api/auth/qr', () => '1234'],
  ];

  it.fails('#216: no signed-in JSON may be stored by the browser', async () => {
    const stored: string[] = [];
    for (const [url, pin] of cases) {
      const res = await (await env.login(pin())).get(url).expect(200);
      if (!res.headers['cache-control']?.includes('no-store')) stored.push(url);
    }
    expect(stored).toEqual([]);
  });

  it('the signed-in answers above exist and GET /data is no-store', async () => {
    for (const [url, pin] of cases) await (await env.login(pin())).get(url).expect(200);
    const res = await env.api().get('/api/data').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
