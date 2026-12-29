import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

const entry = (status: string) => ({ status, by: 'Ann', at: '2026-01-01T00:00:00.000Z' });

const data = () =>
  stockFixture({
    rooms: [
      { id: 'r2', number: '2' },
      { id: 'r3', number: '3' },
    ],
    roomUnits: [{ id: 'door', name: 'Door' }],
    unitStatus: { r2: { door: entry('fix') }, r3: { door: entry('fix') } },
  });

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  window.history.replaceState(null, '', '/rooms');
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const desktop = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(min-width: 1024px)',
    addEventListener() {},
    removeEventListener() {},
  }));

const grouped = () => ({
  ...data(),
  roomUnitGroups: [
    { id: 'bath', name: 'Bathroom' },
    { id: 'tech', name: 'Electronics' },
  ],
  roomUnits: [
    { id: 'door', name: 'Door', group: 'bath' },
    { id: 'tv', name: 'TV', group: 'tech' },
  ],
  unitStatus: { r2: { door: entry('fix'), tv: entry('fix') } },
});

const open = async (stock = data()) => {
  mockApp('admin', stock);
  const { default: App } = await import('../../App');
  render(<App />);
  await screen.findByRole('article', { name: 'Door' });
};

const units = () => screen.getByRole('article', { name: 'Door' });
const chip = (room: string) =>
  within(units()).getByRole('button', { name: `Status of Door in room ${room}` });
const card = (room: string) => screen.queryByRole('article', { name: `Room ${room}` });

describe('rooms status tab', () => {
  it('a chip press keeps the Status tab and opens the room card right of the units', async () => {
    desktop();
    const user = userEvent.setup();
    await open();
    expect(card('2')).toBeNull();
    expect(chip('2')).toHaveAttribute('aria-pressed', 'false');

    await user.click(chip('2'));
    expect(window.location.pathname).toBe('/rooms');
    expect(window.location.search).toBe('');
    expect(screen.getByRole('tab', { name: 'Status' })).toHaveAttribute('aria-selected', 'true');
    expect(
      within(card('2')!).getByRole('combobox', { name: 'Status of Door in room 2' }),
    ).toBeVisible();
    expect(units().compareDocumentPosition(card('2')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('pressing another chip switches the card and highlights that chip', async () => {
    desktop();
    const user = userEvent.setup();
    await open();
    await user.click(chip('2'));
    await user.click(chip('3'));
    expect(card('2')).toBeNull();
    expect(card('3')).not.toBeNull();
    expect(chip('3')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('2')).toHaveAttribute('aria-pressed', 'false');
  });

  it('the chips are as wide as their number and wrap (#172)', async () => {
    await open();
    expect(chip('2')).not.toHaveClass('w-full');
    expect(chip('2')).toHaveClass('min-w-13');
    expect(chip('2').parentElement).toHaveClass('flex-wrap');
  });

  it('× closes the card', async () => {
    desktop();
    const user = userEvent.setup();
    await open();
    await user.click(chip('2'));
    await user.click(screen.getByRole('button', { name: 'Close room 2' }));
    expect(card('2')).toBeNull();
    expect(chip('2')).toHaveAttribute('aria-pressed', 'false');
  });

  it('below lg the card sits above the units and every press scrolls to it', async () => {
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = scroll;
    const user = userEvent.setup();
    await open();
    await user.click(chip('2'));
    expect(card('2')!.compareDocumentPosition(units())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await user.click(chip('2'));
    expect(scroll).toHaveBeenCalledTimes(2);
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  });

  it("pressing a chip of another unit in the same room re-folds to that unit's group", async () => {
    desktop();
    const user = userEvent.setup();
    await open(grouped());
    const select = (unit: string) =>
      within(card('2')!).queryByRole('combobox', { name: `Status of ${unit} in room 2` });
    await user.click(chip('2'));
    expect(select('Door')).toBeInTheDocument();
    expect(select('TV')).not.toBeInTheDocument();

    const tv = screen.getByRole('article', { name: 'TV' });
    await user.click(within(tv).getByRole('button', { name: 'Status of TV in room 2' }));
    expect(select('TV')).toBeInTheDocument();
    expect(select('Door')).not.toBeInTheDocument();
  });

  it('a single-group room shows no toggle when opened from a chip', async () => {
    desktop();
    const user = userEvent.setup();
    await open();
    await user.click(chip('2'));
    expect(within(card('2')!).queryByRole('button', { name: /group/i })).not.toBeInTheDocument();
  });
});

describe('rooms status tab: show green', () => {
  const green = () => ({
    ...data(),
    roomUnits: [
      { id: 'door', name: 'Door' },
      { id: 'tv', name: 'TV' },
    ],
    unitStatus: { r2: { door: entry('fix') } },
  });
  const toggle = () => screen.getByRole('button', { name: 'Show green' });
  const tvIn2 = () => screen.queryByRole('combobox', { name: 'Status of TV in room 2' });

  it('Status hides green by default; the button shows them; remembered per device', async () => {
    desktop();
    const user = userEvent.setup();
    await open(green());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('article', { name: 'TV' })).toBeNull();
    expect(within(units()).queryByRole('button', { name: 'Status of Door in room 3' })).toBeNull();
    await user.click(chip('2'));
    expect(tvIn2()).toBeNull();

    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('article', { name: 'TV' })).toBeVisible();
    expect(chip('3')).toBeVisible();
    expect(tvIn2()).toBeVisible();
    expect(JSON.parse(localStorage.getItem('rooms.status')!)).toMatchObject({ showGreen: true });
    expect(localStorage.getItem('rooms.view')).toBeNull();
  });
});
