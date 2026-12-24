import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuideData } from '@app/shared';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

const guides = (): GuideData => ({
  guides: [
    { id: 'g1', title: 'Basics', pos: 0 },
    { id: 'g2', title: 'Kitchen', pos: 1 },
  ],
  topics: [],
});

type Log = { method: string; path: string; body: unknown }[];

function listRoute(log: Log) {
  return (method: string, path: string, body: unknown) => {
    if (method !== 'GET') log.push({ method, path, body });
    if (path === '/guides') return { status: 200, body: guides() };
    if (path === '/me/guide-reads') return { status: 200, body: {} };
    if (method === 'POST' && path === '/guides') {
      return { status: 201, body: { id: 'g3', title: 'Laundry', pos: 2 } };
    }
    if (method === 'DELETE' && path === '/guides/g1') return { status: 204 };
    return undefined;
  };
}

beforeEach(() => {
  installShims();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const renderAt = async (path: string) => {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  const { default: App } = await import('../App');
  return render(<App />);
};

describe('Guides list (admin)', () => {
  it('adds a guide from the "New guide" line', async () => {
    const log: Log = [];
    mockApp('admin', stockFixture(), listRoute(log));
    await renderAt('/guides');

    await userEvent.type(await screen.findByPlaceholderText('New guide'), 'Laundry');
    await userEvent.click(screen.getByRole('button', { name: 'Add guide' }));

    await waitFor(() =>
      expect(log).toContainEqual(
        expect.objectContaining({
          method: 'POST',
          path: '/guides',
          body: expect.objectContaining({ title: 'Laundry' }),
        }),
      ),
    );
  });

  it('deleting a guide asks first, then deletes it', async () => {
    const log: Log = [];
    mockApp('admin', stockFixture(), listRoute(log));
    await renderAt('/guides');

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Basics' }));
    expect(log.some((c) => c.method === 'DELETE')).toBe(false);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(log).toContainEqual(expect.objectContaining({ method: 'DELETE', path: '/guides/g1' })),
    );
  });

  it('moves a guide down with the keyboard on its grip', async () => {
    const log: Log = [];
    mockApp('admin', stockFixture(), listRoute(log));
    await renderAt('/guides');

    const grip = await screen.findByRole('button', { name: 'Move Basics' });
    grip.focus();
    fireEvent.keyDown(grip, { key: 'ArrowDown' });

    await waitFor(() =>
      expect(log).toContainEqual(
        expect.objectContaining({ method: 'PUT', path: '/guides/order', body: { ids: ['g2', 'g1'] } }),
      ),
    );
  });

  it('a housekeeper reads the list but sees no edit controls', async () => {
    mockApp('housekeeper', stockFixture(), listRoute([]));
    await renderAt('/guides');

    expect(await screen.findByRole('link', { name: /Basics/ })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('New guide')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Basics' })).not.toBeInTheDocument();
  });
});
