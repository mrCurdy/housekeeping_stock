import { afterEach, beforeEach, describe, it } from 'vitest';
import { setup, type TestEnv } from './helpers';

describe('#256: no default-PINs note', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  it('the route is gone', async () => {
    await env.api().get('/api/auth/default-pins').expect(404);
  });
});
