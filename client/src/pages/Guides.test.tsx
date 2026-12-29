import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuideData } from '@app/shared';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

const REVISED = '2026-01-01T00:00:00.000Z';

const guides = (): GuideData => ({
  guides: [
    { id: 'g1', title: 'Basics', pos: 0 },
    { id: 'g2', title: 'Kitchen', pos: 1 },
  ],
  topics: [
    {
      id: 't1',
      guideId: 'g1',
      title: 'Make a bed',
      text: 'Hospital corners.',
      revisedAt: REVISED,
      pos: 0,
      photos: [
        { imageId: 'i2', caption: 'Second in the album', w: 10, h: 10 },
        { imageId: 'i1', caption: 'First in the album', w: 10, h: 10, tone: 'do' },
      ],
      checklist: [{ id: 'p1', text: 'Sheets are tight' }],
    },
    {
      id: 't2',
      guideId: 'g2',
      title: 'Clean the sink',
      text: '',
      revisedAt: REVISED,
      pos: 0,
      photos: [],
    },
  ],
});

/** Routes for the guides API; `reads` answers the member's read marks. */
function guidesRoute(log: string[] = []) {
  return (method: string, path: string) => {
    log.push(`${method} ${path}`);
    if (path === '/guides') return { status: 200, body: guides() };
    if (path === '/me/guide-reads') return { status: 200, body: {} };
    if (method === 'PUT' && path.startsWith('/me/guide-reads/')) {
      return { status: 200, body: { topicId: 't1', readAt: '2026-02-01T00:00:00.000Z' } };
    }
    return undefined;
  };
}

beforeEach(() => {
  installShims();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

/** The router is created once per file, so a new path is announced with a popstate. */
const renderAt = async (path: string) => {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  const { default: App } = await import('../App');
  return render(<App />);
};

describe('Guides page', () => {
  it('lists the guides and opens one to its topics', async () => {
    mockApp('admin', stockFixture(), guidesRoute());
    await renderAt('/guides');

    expect(await screen.findByRole('link', { name: /Basics/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Kitchen/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: /Basics/ }));
    expect(await screen.findByRole('link', { name: /Make a bed/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Clean the sink/ })).not.toBeInTheDocument();
  });
});

describe('Topic sheet', () => {
  it('renders the photos in album order, then the checklist', async () => {
    mockApp('admin', stockFixture(), guidesRoute());
    await renderAt('/guides/g1?topic=t1');

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Sheets are tight')).toBeInTheDocument();
    const photos = within(dialog)
      .getAllByRole('img')
      .map((img) => img.getAttribute('alt') ?? '')
      .filter((alt) => alt.startsWith('Photo '));
    expect(photos).toEqual(['Photo 1: Second in the album', 'Photo 2: First in the album']);
  });

  it('Back closes the sheet and marks the topic read on the server for a member', async () => {
    const log: string[] = [];
    const fetch = mockApp('admin', stockFixture(), guidesRoute(log), { id: 'm1', name: 'Ann' });
    await renderAt('/guides/g1?topic=t1');

    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(log).toContain('PUT /me/guide-reads/t1'));
    expect(fetch).toHaveBeenCalled();
  });

  it('marks the topic read in localStorage for a shared session', async () => {
    mockApp('admin', stockFixture(), guidesRoute());
    await renderAt('/guides/g1?topic=t1');

    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('fomka.guideReads') ?? '{}') as Record<
        string,
        string
      >;
      expect(stored.t1).toBeTruthy();
    });
  });

  it('a removed topic shows "This topic was removed" and Back', async () => {
    mockApp('admin', stockFixture(), guidesRoute());
    await renderAt('/guides/g1?topic=gone');

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('This topic was removed')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});
