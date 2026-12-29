import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '@/test/fetch';
import { api } from './api';

describe('#131: request headers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says JSON on every state-changing request, with or without a body', async () => {
    const fetch = mockApi(() => ({ status: 200, body: {} }));
    await api.post('/auth/logout');
    await api.delete('/auth/qr');
    await api.put('/auth/pins', { pin: '1' });
    await api.get('/data');
    const types = fetch.mock.calls.map(
      ([, init]) => (init?.headers as Record<string, string>)['Content-Type'],
    );
    expect(types).toEqual(['application/json', 'application/json', 'application/json', undefined]);
  });
});
