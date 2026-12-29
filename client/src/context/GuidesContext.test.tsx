import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GuideData } from '@app/shared';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { GuidesProvider, useGuideReads, useGuides } from '@/context/GuidesContext';
import { I18nProvider } from '@/context/I18nContext';
import { ToastProvider } from '@/context/ToastContext';

type Reply = { status: number; body?: unknown };
type Handler = (method: string, path: string, body: unknown) => Reply | Promise<Reply> | undefined;

/** Fake API with `/auth/me` defaulting to admin. */
function fakeApi(route: Handler) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const path = url.replace(/^\/api/, '');
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const reply =
      (await route(method, path, body)) ??
      (path === '/auth/me' ? { status: 200, body: { role: 'admin' } } : { status: 404 });
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.body ?? {}), {
      status: reply.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

const guideData = (): GuideData => ({
  guides: [
    { id: 'g1', title: 'Basics', titles: { en: 'Basics' }, pos: 0 },
    { id: 'g2', title: 'Kitchen', pos: 1 },
  ],
  topics: [
    {
      id: 't1',
      guideId: 'g1',
      title: 'Beds',
      titles: { en: 'Beds in English' },
      text: 'Make beds',
      texts: { en: 'Make beds in English' },
      photos: [],
      revisedAt: '2026-01-01T00:00:00.000Z',
      pos: 0,
    },
    {
      id: 't2',
      guideId: 'g2',
      title: 'Sink',
      text: '',
      photos: [],
      revisedAt: '2026-01-01T00:00:00.000Z',
      pos: 1,
    },
  ],
});

function Consumer() {
  const guides = useGuides();
  const { reads, markRead } = useGuideReads();
  return (
    <div>
      <output aria-label="loading">{guides.loading ? 'loading' : 'ready'}</output>
      <ul>
        {guides.data.guides.map((g) => (
          <li key={g.id}>{g.title}</li>
        ))}
      </ul>
      <p>{guides.data.topics.map((topic) => topic.title).join(', ')}</p>
      <output aria-label="read t1">{reads.t1 ?? 'none'}</output>
      <output aria-label="read t2">{reads.t2 ?? 'none'}</output>
      <button onClick={() => markRead('t1')}>mark t1 read</button>
      <button onClick={() => markRead('t2')}>mark t2 read</button>
      <button onClick={() => guides.renameGuide('g1', 'Changed')}>rename g1</button>
    </div>
  );
}

/** Does not open a guide: shows a button that mounts the consumer. */
function Harness() {
  const [open, setOpen] = useState(false);
  if (!open) return <button onClick={() => setOpen(true)}>Open guide</button>;
  return <Consumer />;
}

const renderGuides = (ui = <Consumer />) =>
  render(
    <I18nProvider>
      <ToastProvider>
        <AuthProvider>
          <GuidesProvider>{ui}</GuidesProvider>
        </AuthProvider>
      </ToastProvider>
    </I18nProvider>,
  );

const readOf = (topic: string) =>
  screen.getByRole('status', { name: `read ${topic}` }).textContent;

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('lang', 'en');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GuidesContext', () => {
  it('loads guides and reads only when a guide page opens', async () => {
    const fetch = fakeApi((method, path) => {
      if (path === '/auth/me')
        return { status: 200, body: { role: 'housekeeper', member: { id: 'm1', name: 'Anna' } } };
      if (path === '/guides' && method === 'GET') return { status: 200, body: guideData() };
      if (path === '/me/guide-reads' && method === 'GET')
        return { status: 200, body: { t1: '2025-01-01T00:00:00.000Z' } };
    });
    renderGuides(<Harness />);
    const open = await screen.findByRole('button', { name: 'Open guide' });
    const called = (path: string) =>
      fetch.mock.calls.some(([url]) => String(url) === `/api${path}`);
    expect(called('/guides')).toBe(false);
    expect(called('/me/guide-reads')).toBe(false);

    await userEvent.click(open);
    expect(await screen.findByText('Basics')).toBeInTheDocument();
    // English versions are shown for titles and text
    expect(screen.getByText('Beds in English, Sink')).toBeInTheDocument();
    await waitFor(() => expect(readOf('t1')).toBe('2025-01-01T00:00:00.000Z'));
    expect(called('/guides')).toBe(true);
    expect(called('/me/guide-reads')).toBe(true);
  });

  it('marks a topic read optimistically and keeps the server time', async () => {
    const put = deferred<Reply>();
    const fetch = fakeApi((method, path) => {
      if (path === '/auth/me')
        return { status: 200, body: { role: 'housekeeper', member: { id: 'm1', name: 'Anna' } } };
      if (path === '/guides' && method === 'GET') return { status: 200, body: guideData() };
      if (path === '/me/guide-reads' && method === 'GET')
        return { status: 200, body: { t1: '2025-01-01T00:00:00.000Z' } };
      if (path === '/me/guide-reads/t1' && method === 'PUT') return put.promise;
    });
    renderGuides();
    expect(await screen.findByText('Basics')).toBeInTheDocument();
    await waitFor(() => expect(readOf('t1')).toBe('2025-01-01T00:00:00.000Z'));

    await userEvent.click(screen.getByRole('button', { name: 'mark t1 read' }));
    expect(readOf('t1')).not.toBe('2025-01-01T00:00:00.000Z');
    expect(fetch).toHaveBeenCalledWith(
      '/api/me/guide-reads/t1',
      expect.objectContaining({ method: 'PUT' }),
    );

    await act(async () =>
      put.resolve({ status: 200, body: { topicId: 't1', readAt: '2026-03-03T00:00:00.000Z' } }),
    );
    expect(readOf('t1')).toBe('2026-03-03T00:00:00.000Z');
  });

  it('a failed read mark shows a toast and reloads the reads', async () => {
    let gets = 0;
    fakeApi((method, path) => {
      if (path === '/auth/me')
        return { status: 200, body: { role: 'housekeeper', member: { id: 'm1', name: 'Anna' } } };
      if (path === '/guides' && method === 'GET') return { status: 200, body: guideData() };
      if (path === '/me/guide-reads' && method === 'GET') {
        gets++;
        return { status: 200, body: { t1: '2025-01-01T00:00:00.000Z' } };
      }
      if (path === '/me/guide-reads/t1' && method === 'PUT')
        return { status: 500, body: { error: { code: 'X', message: 'boom' } } };
    });
    renderGuides();
    expect(await screen.findByText('Basics')).toBeInTheDocument();
    await waitFor(() => expect(readOf('t1')).toBe('2025-01-01T00:00:00.000Z'));

    await userEvent.click(screen.getByRole('button', { name: 'mark t1 read' }));
    expect(await screen.findByText('Not saved')).toBeInTheDocument();
    await waitFor(() => expect(gets).toBe(2));
    await waitFor(() => expect(readOf('t1')).toBe('2025-01-01T00:00:00.000Z'));
  });

  it('keeps read marks in localStorage for a shared session', async () => {
    localStorage.setItem('fomka.guideReads', JSON.stringify({ t1: '2025-01-01T00:00:00.000Z' }));
    const fetch = fakeApi((method, path) => {
      if (path === '/auth/me') return { status: 200, body: { role: 'housekeeper' } };
      if (path === '/guides' && method === 'GET') return { status: 200, body: guideData() };
    });
    renderGuides();
    expect(await screen.findByText('Basics')).toBeInTheDocument();
    expect(readOf('t1')).toBe('2025-01-01T00:00:00.000Z');
    expect(readOf('t2')).toBe('none');

    await userEvent.click(screen.getByRole('button', { name: 'mark t2 read' }));
    expect(readOf('t1')).toBe('2025-01-01T00:00:00.000Z');
    expect(readOf('t2')).not.toBe('none');
    const stored = JSON.parse(localStorage.getItem('fomka.guideReads')!) as Record<string, string>;
    expect(stored.t1).toBe('2025-01-01T00:00:00.000Z');
    expect(stored.t2).toBe(readOf('t2'));
    expect(
      fetch.mock.calls.some(([url]) => String(url).includes('/me/guide-reads')),
    ).toBe(false);
  });

  it('shows an optimistic rename and reloads when the save fails', async () => {
    const patch = deferred<Reply>();
    let guideGets = 0;
    const fetch = fakeApi((method, path) => {
      if (path === '/guides' && method === 'GET') {
        guideGets++;
        return { status: 200, body: guideData() };
      }
      if (path === '/guides/g1' && method === 'PATCH') return patch.promise;
    });
    renderGuides();
    expect(await screen.findByText('Basics')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'rename g1' }));
    expect(screen.getByText('Changed')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      '/api/guides/g1',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ title: 'Changed', lang: 'en' }),
      }),
    );

    await act(async () =>
      patch.resolve({ status: 500, body: { error: { code: 'X', message: 'boom' } } }),
    );
    expect(await screen.findByText('Not saved')).toBeInTheDocument();
    await waitFor(() => expect(guideGets).toBe(2));
    await waitFor(() => expect(screen.getByText('Basics')).toBeInTheDocument());
    expect(screen.queryByText('Changed')).not.toBeInTheDocument();
  });
});
