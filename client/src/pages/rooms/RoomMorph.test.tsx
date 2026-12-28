import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

const entry = { status: 'fix', by: 'Ann', at: '2026-01-01T00:00:00.000Z' };
const hotel = () =>
  stockFixture({
    rooms: [
      { id: 'r2', number: '2' },
      { id: 'r3', number: '3' },
    ],
    roomUnits: [{ id: 'door', name: 'Door' }],
    unitStatus: { r2: { door: entry }, r3: { door: entry } },
  });

const layers = () => document.querySelectorAll('[data-morph-layer]');
const blobs = () => document.querySelectorAll('[data-morph-layer="card"] [data-morph-blob]');
const goo = () => document.querySelector('[data-morph-layer="card"] filter');
const leftovers = () =>
  document.querySelectorAll('[data-morph-layer], [data-morph-shell], [data-room-morph]');
const settled = () => waitFor(() => expect(leftovers()).toHaveLength(0));

const media = ({ desktop = true, reduced = false } = {}) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') ? reduced : query.includes('min-width') && desktop,
    addEventListener() {},
    removeEventListener() {},
  }));

/** jsdom has no layout and no animations: every element is a visible 100 px box. */
beforeEach(() => {
  vi.resetModules(); // the router reads the address once
  media();
  installShims();
  localStorage.clear();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const shown = this.isConnected && !this.closest('dialog:not([open])');
    return shown ? new DOMRect(10, 10, 100, 100) : new DOMRect();
  });
  Element.prototype.animate = vi.fn(() => ({ cancel() {} }) as unknown as Animation);
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  window.innerWidth = 1024;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = async (path: string) => {
  window.history.replaceState(null, '', path);
  mockApp('admin', hotel());
  const { default: App } = await import('../../App');
  render(<App />);
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const card = (room: string) => screen.getByRole('article', { name: `Room ${room}` });
const chip = (room: string) => `Status of Door in room ${room}`;

describe('room card morph (#153)', () => {
  it('Status: the card grows out of the chip, flows into another one and returns', async () => {
    await open('/rooms');
    await screen.findByRole('article', { name: 'Door' });
    expect(layers()).toHaveLength(0);

    press(chip('2'));
    expect(card('2').querySelector('[data-morph-layer="card"]')).not.toBeNull();
    expect(blobs()).toHaveLength(1);
    expect(goo()).not.toBeNull();
    // the card is real and usable during the move
    expect(within(card('2')).getByRole('combobox')).toBeEnabled();
    await settled();

    press(chip('3'));
    // the card itself, the new chip merging in and a drop going home
    expect(blobs()).toHaveLength(3);
    await settled();

    press('Close room 3');
    expect(screen.queryByRole('article', { name: 'Room 3' })).toBeNull();
    const [layer] = layers();
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer).toHaveAttribute('inert');
    expect(layer!.querySelector('[id]:not(filter), [name]')).toBeNull();
    expect(layer).toHaveTextContent('3');
    await settled();
  });

  it('Inspection on a phone: no goo, tile to card and back', async () => {
    media({ desktop: false });
    window.innerWidth = 390;
    localStorage.setItem('rooms.view', JSON.stringify({ mode: 'compact' }));
    await open('/rooms/inspection');
    await screen.findByRole('button', { name: 'Open room 2' });
    press('Open room 2');
    expect(blobs()).toHaveLength(1);
    expect(goo()).toBeNull();
    press('Open room 3');
    expect(blobs()).toHaveLength(1);
    press('Close room 3');
    expect(blobs()).toHaveLength(1);
    await settled();
    expect(screen.getByRole('button', { name: 'Open room 3' })).toBeVisible();
  });

  it('Cleaning: the dialog grows out of the tile; ×, Esc and Cancel return it', async () => {
    await open('/cleaning');
    await screen.findByRole('button', { name: /^Room 2: / });
    for (const close of ['Close', 'Esc', 'Cancel']) {
      press(/^Room 2: /);
      const dialog = screen.getByRole('dialog');
      expect(dialog.querySelector('[data-morph-layer="card"]')).not.toBeNull();
      if (close === 'Esc') fireEvent(dialog, new Event('cancel', { cancelable: true }));
      else fireEvent.click(within(dialog).getByRole('button', { name: close }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(layers()).toHaveLength(1);
      expect(blobs()).toHaveLength(1);
    }
    await settled();
  });

  // Over the dim backdrop two half-clear surfaces add up to less than one: a dark blink (#254)
  it('Cleaning: the dialog is opaque before the shape under it fades', async () => {
    await open('/cleaning');
    await screen.findByRole('button', { name: /^Room 2: / });
    const shells: (string | undefined)[] = [];
    vi.mocked(Element.prototype.animate).mockImplementation(function (this: Element, frames) {
      const el = this as HTMLElement;
      if (el.dataset.morphLayer === 'card' && frames && 'opacity' in frames) {
        shells.push(screen.getByRole('dialog').dataset.morphShell);
      }
      return { cancel() {} } as unknown as Animation;
    });
    press(/^Room 2: /);
    await settled();
    expect(shells).toEqual([undefined]);
  });

  it('fast clicks leave one move and nothing behind, also when the page is left', async () => {
    await open('/rooms');
    await screen.findByRole('article', { name: 'Door' });
    for (const room of ['2', '3', '2', '3']) press(chip(room));
    expect(layers()).toHaveLength(1);
    press('Close room 3');
    press(chip('3'));
    expect(layers()).toHaveLength(1);
    act(() => void fireEvent.click(screen.getByRole('link', { name: 'Settings' })));
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    expect(document.querySelector('[data-morph-layer="card"]')).toBeNull();
    await settled();
  });

  it('reduced motion: instant', async () => {
    media({ reduced: true });
    await open('/rooms');
    await screen.findByRole('article', { name: 'Door' });
    press(chip('2'));
    expect(card('2')).toBeVisible();
    expect(leftovers()).toHaveLength(0);
    press('Close room 2');
    expect(leftovers()).toHaveLength(0);
  });
});
