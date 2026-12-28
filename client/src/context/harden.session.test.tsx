import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '@/test/fetch';
import { AuthProvider, useAuth } from './AuthContext';
import { ToastProvider } from './ToastContext';

afterEach(() => {
  vi.unstubAllGlobals();
});

function Inside() {
  const { logout } = useAuth();
  return <button onClick={() => void logout().catch(() => {})}>Log out</button>;
}

/** Hardening H02: sessions on the client. */
describe('H02 logout', () => {
  it('#121: a logout the server did not do is not shown as logged out', async () => {
    const fetch = mockApi((method, path) => {
      if (path === '/auth/me') return { status: 200, body: { role: 'housekeeper' } };
      if (method === 'POST' && path === '/auth/logout') return { status: 500, body: {} };
    });
    render(
      <AuthProvider>
        <Inside />
      </AuthProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 20));
    // the session cookie is still valid: the app must not pretend it is gone
    expect(screen.queryByLabelText('PIN')).not.toBeInTheDocument();
  });

  it('#121: says that logging out failed', async () => {
    mockApi((method, path) => {
      if (path === '/auth/me') return { status: 200, body: { role: 'housekeeper' } };
      if (method === 'POST' && path === '/auth/logout') return { status: 500, body: {} };
    });
    render(
      <ToastProvider>
        <AuthProvider>
          <Inside />
        </AuthProvider>
      </ToastProvider>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByText('Not logged out')).toBeInTheDocument();
  });
});
