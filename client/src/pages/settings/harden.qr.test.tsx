import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { emptyStockData } from '@app/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockPageApi } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { QrCard } from './QrCard';

afterEach(() => vi.unstubAllGlobals());

const qrApi = (status: { status: number; body?: unknown }) =>
  mockPageApi({
    data: { ...emptyStockData(), settings: {} },
    route: (method, path) => {
      if (path !== '/auth/qr') return;
      if (method === 'GET') return status;
      if (method === 'DELETE') return { status: 204 };
      return { status: 201, body: { token: 'tok', createdAt: '2026-01-02T10:00:00Z' } };
    },
  });

const sent = (fetch: ReturnType<typeof qrApi>, method: string) =>
  fetch.mock.calls.filter(([url, init]) => url === '/api/auth/qr' && init?.method === method);

const active = { status: 200, body: { active: true, createdAt: '2026-01-01T10:00:00Z' } };

describe('hardening: QR card', () => {
  it('asks before replacing or revoking a code, and does nothing on cancel', async () => {
    const fetch = qrApi(active);
    renderPage(<QrCard />);
    for (const name of ['Make a new QR code', 'Revoke']) {
      await userEvent.click(await screen.findByRole('button', { name }));
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    }
    expect(sent(fetch, 'POST')).toHaveLength(0);
    expect(sent(fetch, 'DELETE')).toHaveLength(0);
  });

  it('revokes after the confirmation', async () => {
    const fetch = qrApi(active);
    renderPage(<QrCard />);
    await userEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(sent(fetch, 'DELETE')).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Make QR code' })).toBeInTheDocument();
  });

  it('#122: does not replace a code unasked when its status failed to load', async () => {
    const fetch = qrApi({ status: 500, body: { error: { code: 'INTERNAL', message: 'boom' } } });
    renderPage(<QrCard />);
    await screen.findByText(/boom|went wrong|server/i);
    const make = screen.queryByRole('button', { name: /make/i });
    if (make) await userEvent.click(make);
    expect(sent(fetch, 'POST')).toHaveLength(0);
  });

  it('#122: shows the status after a retry', async () => {
    const reply = { status: 500, body: { error: { code: 'INTERNAL', message: 'boom' } } };
    qrApi(reply);
    renderPage(<QrCard />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    Object.assign(reply, active);
    await userEvent.click(retry);
    expect(await screen.findByRole('button', { name: 'Make a new QR code' })).toBeInTheDocument();
  });
});
