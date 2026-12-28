import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

describe('#124: default PINs in use', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  const roles = async () => (await env.api().get('/api/auth/default-pins').expect(200)).body.roles;
  const change = (role: string, pin: string) =>
    env.api().put('/api/auth/pins').send({ role, pin }).expect(204);

  it('names the roles whose PIN is still the built-in one', async () => {
    expect(await roles()).toEqual(['admin', 'housekeeper', 'reception']);
    await change('admin', '4821');
    expect(await roles()).toEqual(['housekeeper', 'reception']);
    await change('housekeeper', '4822');
    await change('reception', '4823');
    expect(await roles()).toEqual([]);
    // back to a default: warned again
    await change('reception', RECEPTION_PIN);
    expect(await roles()).toEqual(['reception']);
  });

  it('is for the admin only', async () => {
    for (const pin of [HOUSEKEEPER_PIN, RECEPTION_PIN])
      await (await env.login(pin)).get('/api/auth/default-pins').expect(403);
    await env.request().get('/api/auth/default-pins').expect(401);
  });
});
