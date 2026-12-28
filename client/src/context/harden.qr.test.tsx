import { render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unauthorized } from '@/test/fetch';
import { AuthProvider, useAuth } from './AuthContext';

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const Inside = () => <p>Role: {useAuth().role}</p>;

/** A server that knows the key `abc`; the session exists only once the link call is answered. */
const server = () => {
  let linked = false;
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/auth/link') {
        await new Promise((resolve) => setTimeout(resolve, 50));
        linked = true;
      } else if (!linked) {
        return reply(401, unauthorized.body);
      }
      return reply(200, { role: 'housekeeper' });
    }),
  );
};

describe('hardening: QR key in the address', () => {
  it('leaves the address before anything is sent, even when the server is unreachable', async () => {
    window.history.replaceState(null, '', '/?key=abc#top');
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        seen.push(window.location.href);
        throw new TypeError('offline');
      }),
    );
    render(
      <AuthProvider>
        <Inside />
      </AuthProvider>,
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.join()).not.toContain('key=');
    expect(window.location.hash).toBe('#top');
  });

  it.fails('#123: logs in from the QR key under StrictMode (npm run dev)', async () => {
    window.history.replaceState(null, '', '/?key=abc');
    server();
    render(
      <StrictMode>
        <AuthProvider>
          <Inside />
        </AuthProvider>
      </StrictMode>,
    );
    expect(await screen.findByText('Role: housekeeper')).toBeInTheDocument();
  });
});
