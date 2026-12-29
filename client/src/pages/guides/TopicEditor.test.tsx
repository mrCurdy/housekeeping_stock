import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuideData } from '@app/shared';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

// Photo processing is browser-only: the editor's upload flow gets a fixed result
vi.mock('@/lib/images', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/images')>();
  return {
    ...actual,
    prepareImage: vi.fn(async () => ({
      full: new Blob(['full-bytes'], { type: 'image/jpeg' }),
      thumb: new Blob(['thumb-bytes'], { type: 'image/jpeg' }),
      w: 800,
      h: 600,
    })),
  };
});

const REVISED = '2026-01-01T00:00:00.000Z';

const guides = (): GuideData => ({
  guides: [{ id: 'g1', title: 'Basics', pos: 0 }],
  topics: [
    {
      id: 't1',
      guideId: 'g1',
      title: 'Make a bed',
      text: 'Hospital corners.',
      revisedAt: REVISED,
      pos: 0,
      photos: [
        { imageId: 'i1', caption: 'First', w: 10, h: 10, tone: 'do' },
        { imageId: 'i2', caption: 'Second', w: 10, h: 10 },
      ],
    },
  ],
});

type Log = { method: string; path: string; body: unknown }[];

/** The guides API for an editor session; `log` records every write. */
function editorRoute(log: Log) {
  return (method: string, path: string, body: unknown) => {
    if (method !== 'GET') log.push({ method, path, body });
    if (path === '/guides') return { status: 200, body: guides() };
    if (path === '/me/guide-reads') return { status: 200, body: {} };
    if (method === 'POST' && path === '/guide-images') {
      return { status: 201, body: { id: 'img9', w: 800, h: 600 } };
    }
    if (method === 'PATCH' && path === '/guide-topics/t1') {
      return { status: 200, body: { ...guides().topics[0] } };
    }
    return undefined;
  };
}

beforeEach(() => {
  installShims();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const openEditor = async (log: Log) => {
  mockApp('admin', stockFixture(), editorRoute(log));
  window.history.replaceState(null, '', '/guides/g1');
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  const { default: App } = await import('../../App');
  render(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Edit Make a bed' }));
  // Modal names its dialog by the heading inside it
  const heading = await screen.findByRole('heading', { name: 'Make a bed' });
  return heading.closest('dialog') as HTMLElement;
};

describe('Topic editor (admin)', () => {
  it('uploads picked photos and adds them to the album', async () => {
    const log: Log = [];
    const dialog = await openEditor(log);

    const input = within(dialog).getByLabelText('Add photos');
    await userEvent.upload(input, new File(['x'], 'bed.jpg', { type: 'image/jpeg' }));

    await waitFor(() => {
      const patch = log.find((c) => c.method === 'PATCH' && c.path === '/guide-topics/t1');
      expect(patch).toBeDefined();
      const photos = (patch!.body as { photos: { imageId: string }[] }).photos;
      expect(photos.map((p) => p.imageId)).toEqual(['i1', 'i2', 'img9']);
    });
    expect(log.some((c) => c.path === '/guide-images')).toBe(true);
  });

  it('a caption saves on blur', async () => {
    const log: Log = [];
    const dialog = await openEditor(log);

    const caption = within(dialog).getByLabelText('Caption for photo 1');
    await userEvent.clear(caption);
    await userEvent.type(caption, 'Tight corners');
    fireEvent.blur(caption);

    await waitFor(() => {
      const patch = log.find((c) => c.path === '/guide-topics/t1');
      const photos = (patch!.body as { photos: object[] }).photos;
      expect(photos[0]).toMatchObject({ caption: 'First', captions: { en: 'Tight corners' } });
    });
  });

  it('a small fix is saved with minor set, so readers keep their mark', async () => {
    const log: Log = [];
    const dialog = await openEditor(log);

    await userEvent.click(within(dialog).getByLabelText("Small fix – don't mark as updated"));
    const text = within(dialog).getByLabelText('Text');
    await userEvent.clear(text);
    await userEvent.type(text, 'Hospital corners, tucked.');
    fireEvent.blur(text);

    await waitFor(() => {
      const patch = log.find((c) => c.path === '/guide-topics/t1');
      expect(patch!.body).toMatchObject({ text: 'Hospital corners, tucked.', minor: true });
    });
  });

  it('moves a photo up with the keyboard on its grip', async () => {
    const log: Log = [];
    const dialog = await openEditor(log);

    const grip = within(dialog).getByRole('button', { name: 'Move photo 2' });
    grip.focus();
    fireEvent.keyDown(grip, { key: 'ArrowUp' });

    await waitFor(() => {
      const patch = log.find((c) => c.path === '/guide-topics/t1');
      const photos = (patch!.body as { photos: { imageId: string }[] }).photos;
      expect(photos.map((p) => p.imageId)).toEqual(['i2', 'i1']);
    });
  });
});
