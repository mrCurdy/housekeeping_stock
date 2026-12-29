import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuideData, GuidePhoto } from '@app/shared';
import { prepareImage, type PreparedImage } from '@/lib/images';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

vi.mock('@/lib/images', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/images')>();
  return { ...actual, prepareImage: vi.fn() };
});

const PREPARED: PreparedImage = {
  full: new Blob(['full'], { type: 'image/jpeg' }),
  thumb: new Blob(['thumb'], { type: 'image/jpeg' }),
  w: 800,
  h: 600,
};

const guides = (topicTitle = 'Make a bed'): GuideData => ({
  guides: [{ id: 'g1', title: 'Basics', pos: 0 }],
  topics: [
    {
      id: 't1',
      guideId: 'g1',
      title: topicTitle,
      text: 'Hospital corners.',
      revisedAt: '2026-01-01T00:00:00.000Z',
      pos: 0,
      photos: [{ imageId: 'i1', caption: 'First', w: 10, h: 10 }],
    },
  ],
});

type Log = { method: string; path: string; body: unknown }[];
type Server = { data: GuideData; fail?: boolean };

const open = async (path: string, server: Server, log: Log = []) => {
  mockApp('admin', stockFixture(), (method, url, body) => {
    if (method !== 'GET') log.push({ method, path: url, body });
    if (url === '/guides') {
      return server.fail ? { status: 500 } : { status: 200, body: server.data };
    }
    if (url === '/me/guide-reads') return { status: 200, body: {} };
    if (url === '/guide-images') return { status: 201, body: { id: 'img9', w: 800, h: 600 } };
    if (url === '/guide-topics/t1') return { status: 200, body: server.data.topics[0] };
    return undefined;
  });
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  const { default: App } = await import('../../App');
  render(<App />);
};

const lastPhotos = (log: Log) => {
  const patch = log.filter((c) => c.path === '/guide-topics/t1').at(-1);
  return (patch?.body as { photos: GuidePhoto[] } | undefined)?.photos;
};

beforeEach(() => {
  installShims();
  localStorage.clear();
  localStorage.setItem('lang', 'en');
  vi.mocked(prepareImage).mockResolvedValue(PREPARED);
});
afterEach(() => vi.unstubAllGlobals());

describe('H18 guides (client)', () => {
  it('#211: a caption edit changes the version of the UI language, not the base', async () => {
    const log: Log = [];
    await open('/guides/g1', { data: guides() }, log);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Make a bed' }));

    const caption = await screen.findByLabelText('Caption for photo 1');
    await userEvent.clear(caption);
    await userEvent.type(caption, 'Tight');
    fireEvent.blur(caption);

    await waitFor(() => expect(lastPhotos(log)).toBeDefined());
    expect(lastPhotos(log)![0]).toMatchObject({ caption: 'First', captions: { en: 'Tight' } });
  });

  it('#211: a checklist point edit keeps the base and the other versions', async () => {
    const log: Log = [];
    const data = guides();
    data.topics[0]!.checklist = [{ id: 'p1', text: 'Corners', texts: { et: 'Nurgad' } }];
    await open('/guides/g1', { data }, log);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Make a bed' }));

    const point = await screen.findByDisplayValue('Corners');
    await userEvent.clear(point);
    await userEvent.type(point, 'Tight');
    fireEvent.blur(point);

    await waitFor(() => expect(log.some((c) => c.path === '/guide-topics/t1')).toBe(true));
    const sent = log.at(-1)!.body as { checklist: unknown[] };
    expect(sent.checklist[0]).toEqual({
      id: 'p1',
      text: 'Corners',
      texts: { et: 'Nurgad', en: 'Tight' },
    });
  });

  it('#213: an upload finishing after the editor was reopened keeps the newer edits', async () => {
    const log: Log = [];
    let finish!: (p: PreparedImage) => void;
    vi.mocked(prepareImage).mockReturnValueOnce(new Promise((r) => (finish = r)));
    await open('/guides/g1', { data: guides() }, log);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Make a bed' }));
    const input = await screen.findByLabelText('Add photos');
    await userEvent.upload(input, new File(['x'], 'bed.jpg', { type: 'image/jpeg' }));

    const dialog = input.closest('dialog') as HTMLElement;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await userEvent.click(screen.getByRole('button', { name: 'Edit Make a bed' }));
    const caption = await screen.findByLabelText('Caption for photo 1');
    await userEvent.clear(caption);
    await userEvent.type(caption, 'Kept');
    fireEvent.blur(caption);
    await waitFor(() => expect(JSON.stringify(lastPhotos(log))).toContain('Kept'));

    finish(PREPARED);
    await waitFor(() => expect(log.some((c) => c.path === '/guide-images')).toBe(true));
    await new Promise((r) => setTimeout(r, 100));
    expect(JSON.stringify(lastPhotos(log))).toContain('Kept');
    expect(JSON.stringify(lastPhotos(log))).toContain('img9');
  });

  it('#214: a guide page opened again shows what changed on the server meanwhile', async () => {
    const server: Server = { data: guides() };
    await open('/guides/g1', server);
    await screen.findByText('Make a bed');
    await userEvent.click(screen.getByRole('link', { name: 'Back' }));
    await screen.findByDisplayValue('Basics');

    server.data = guides('Make a bed properly');
    await userEvent.click(screen.getByRole('link', { name: 'Open Basics' }));

    expect(await screen.findByText('Make a bed properly')).toBeInTheDocument();
  });

  it('#215: the topic sheet shows the load error instead of spinning for ever', async () => {
    await open('/guides/g1?topic=t1', { data: guides(), fail: true });

    const sheet = await screen.findByRole('dialog', { name: 'Guides' });
    await waitFor(() => expect(within(sheet).queryByRole('status')).not.toBeInTheDocument());
    expect(within(sheet).getByRole('alert')).toBeInTheDocument();
    expect(localStorage.getItem('fomka.guideReads')).toBeNull();
  });
});
