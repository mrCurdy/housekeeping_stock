import type { StockData } from '@app/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MORPH_MS } from '@/lib/morph';
import { SETTLE_MS } from '@/lib/morphDom';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollTo ??= () => {};
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function start(menu = 'Close menu', path = '/stock', extra: Partial<StockData> = {}) {
  window.history.replaceState(null, '', path);
  mockApp('admin', stockFixture(extra));
  const { default: App } = await import('@/App');
  render(<App />);
  await screen.findByRole('button', { name: menu });
}
const BRAND = 'Fomka';
const CAT = 'Show a cat';
const teamLink = () => screen.queryByRole('link', { name: 'Dispatcher' });

describe('AppShell desktop sidebar', () => {
  it('the hamburger hides the sidebar and shows it again', async () => {
    await start(); // starts open
    expect(teamLink()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(teamLink()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(teamLink()).not.toBeNull();
  });

  it('a NAV link click keeps the sidebar open', async () => {
    await start();
    fireEvent.click(teamLink()!);
    await waitFor(() => expect(window.location.pathname).toBe('/team'));
    expect(teamLink()).not.toBeNull();
  });

  it('the brand name stays in the header when the sidebar is hidden', async () => {
    await start();
    const brand = () => screen.getByText(BRAND, { selector: 'header span' });
    const before = brand();
    const menu = screen.getByRole('button', { name: 'Close menu' });
    expect(menu.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(menu);
    expect(screen.getAllByText(BRAND, { selector: 'header span' })).toHaveLength(1);
    expect(brand()).toBe(before);
  });
});

describe('AppShell cat (#249)', () => {
  beforeEach(installShims);
  const cat = () => screen.queryByAltText<HTMLImageElement>('Random cat');
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('the name is plain text; the button left of the language switch shows cats', async () => {
    await start();
    const name = screen.getByText(BRAND, { selector: 'header span' });
    expect(name.closest('a, button, [tabindex]')).toBeNull();
    expect(document.querySelector('img[src*="cataas"]')).toBeNull();

    const button = screen.getByRole('button', { name: CAT });
    const language = screen.getByRole('button', { name: 'Language' });
    expect(
      button.compareDocumentPosition(language) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(button);
    const dialog = screen.getByRole('dialog');
    const first = cat()!;
    expect(dialog).toContainElement(first);
    expect(first.src).toMatch(/^https:\/\/cataas\.com\/cat\?/);
    expect(first.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(first.getAttribute('crossorigin')).toBe('anonymous');
    expect(first.className).toContain('object-contain');
    // Loading until the picture is there
    expect(first.className).toContain('invisible');
    expect(within(dialog).getByRole('status')).toBeInTheDocument();
    fireEvent.load(first);
    expect(first.className).not.toContain('invisible');
    expect(within(dialog).queryByRole('status')).toBeNull();

    press('Another cat');
    expect(cat()!.src).not.toBe(first.src);
    expect(within(dialog).getByRole('status')).toBeInTheDocument();

    press('Close');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cat()).toBeNull();
  });

  it('a picture that fails to load says so and can be tried again', async () => {
    await start();
    press(CAT);
    const failed = cat()!.src;
    fireEvent.error(cat()!);
    expect(cat()).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('No cat this time');
    press('Try again');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(cat()!.src).not.toBe(failed);
  });
});

describe('AppShell box button (#110, #115)', () => {
  it('the menu button shows a closed box, open when the menu is open', async () => {
    await start();
    const button = () => screen.getByRole('button', { name: /(Open|Close) menu/, expanded: open });
    let open = true;
    const box = () => button().querySelector('[data-box]')!;
    const flaps = () =>
      [...box().querySelectorAll<SVGElement>('[data-flap]')].map((f) => f.style.transform);
    expect(box().getAttribute('data-box')).toBe('open');
    const opened = flaps();
    expect(opened).toHaveLength(2);
    fireEvent.click(button());
    open = false;
    expect(box().getAttribute('data-box')).toBe('closed');
    const closed = flaps();
    expect(closed).toHaveLength(2);
    expect(closed[0]).not.toEqual(opened[0]);
    expect(closed[1]).not.toEqual(opened[1]);
    expect(teamLink()).toBeNull();
    // The name has no badge of its own
    expect(screen.getByText(BRAND, { selector: 'header span' }).querySelector('svg')).toBeNull();
  });
});

describe('AppShell menu slide (#101)', () => {
  // The menu stays mounted so it can slide out: a closed one must be out of reach
  const links = () => screen.getByText('Dispatcher', { selector: 'nav span' });
  const reachable = () => !links().closest('[inert]') && teamLink() !== null;

  it('the menu toggle hides the links from the keyboard when closed and brings them back', async () => {
    await start();
    expect(reachable()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(links().closest('[inert]')).not.toBeNull();
    expect(teamLink()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(reachable()).toBe(true);
  });

  it('quick repeated toggles end in the state of the last click', async () => {
    await start();
    const menu = screen.getByRole('button', { name: 'Close menu' });
    for (let i = 1; i <= 5; i++) {
      fireEvent.click(menu);
      expect(reachable()).toBe(i % 2 === 0);
      expect(menu.getAttribute('aria-expanded')).toBe(String(i % 2 === 0));
    }
  });

  it('the phone drawer is out of reach until opened, and again after a link click', async () => {
    const width = window.innerWidth;
    window.innerWidth = 500;
    try {
      await start('Open menu');
      expect(reachable()).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
      expect(reachable()).toBe(true);
      fireEvent.click(teamLink()!);
      await waitFor(() => expect(window.location.pathname).toBe('/team'));
      expect(reachable()).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
      expect(reachable()).toBe(true);
    } finally {
      window.innerWidth = width;
    }
  });
});

describe('AppShell content width', () => {
  const box = () => screen.getByRole('main').firstElementChild as HTMLElement;
  it('the Team plan page is not capped at max-w-7xl; Stock is', async () => {
    await start();
    expect(box().className).toContain('max-w-7xl');
    fireEvent.click(teamLink()!);
    await waitFor(() => expect(window.location.pathname).toBe('/team'));
    await waitFor(() => expect(box().className).not.toContain('max-w-7xl'));
    fireEvent.click(await screen.findByRole('tab', { name: /schedule/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/team/schedule'));
    await waitFor(() => expect(box().className).toContain('max-w-7xl'));
  });
});

describe('AppShell page title', () => {
  it('on desktop the page title is in the header, the description stays in the page', async () => {
    await start();
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('banner').contains(h1)).toBe(true);
    expect(screen.getByRole('main').contains(h1)).toBe(false);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const desc = screen.getByRole('main').querySelector('p.text-fg-muted');
    expect(desc).not.toBeNull();
  });
});

describe('AppShell on a phone (#113)', () => {
  const width = window.innerWidth;
  beforeEach(() => {
    window.innerWidth = 500;
  });
  afterEach(() => {
    window.innerWidth = width;
  });
  const h1 = () => screen.getByRole('heading', { level: 1 });

  it('the phone header shows the page title, on Inventory count the location', async () => {
    await start('Open menu', '/counter', {
      locations: [
        { id: 'f1', name: 'Floor 1' },
        { id: 'f2', name: '' },
      ],
    });
    const room = await screen.findByLabelText('Choose a room');
    expect(screen.getByRole('banner').contains(h1())).toBe(true);
    expect(h1().textContent).toBe('Inventory count');
    fireEvent.change(room, { target: { value: 'f1' } });
    await waitFor(() => expect(h1().textContent).toBe('Floor 1'));
    expect(screen.getByRole('banner').contains(h1())).toBe(true);
    fireEvent.change(room, { target: { value: 'f2' } });
    await waitFor(() => expect(h1().textContent).toBe('Unnamed room'));
    // The title's place is the name's, and neither is a button (#249)
    const name = screen.getByText(BRAND, { selector: 'header span' });
    expect(name.parentElement!.contains(h1())).toBe(true);
    expect(h1().closest('button, a')).toBeNull();
    expect(name.parentElement!.querySelector('button')).toBeNull();
  });

  it('the phone menu has no logo or close button and the header button closes it', async () => {
    await start('Open menu');
    const menu = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(menu);
    const drawer = screen.getByRole('complementary');
    expect(drawer.querySelector('button, [data-arrangement]')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Close menu' })).toEqual([menu]);
    // Opens below the header, as tall as its links
    expect(drawer.parentElement!.className).toContain('top-14');
    expect(drawer.className).not.toContain('inset-y-0');
    fireEvent.click(menu);
    expect(teamLink()).toBeNull();
    fireEvent.click(menu);
    expect(teamLink()).not.toBeNull();
    fireEvent.click(drawer.previousElementSibling!); // the scrim
    expect(teamLink()).toBeNull();
  });
});

describe('AppShell window scroll (#080)', () => {
  it('the shell contains and clips everything, so the browser window never scrolls', async () => {
    await start();
    const shell = screen.getByRole('main').closest('div.h-full') as HTMLElement;
    expect(shell.className).toContain('relative');
    expect(shell.className).toContain('overflow-clip');
  });
});

describe('AppShell header fade (#102)', () => {
  it('the fade is on only after the page is scrolled', async () => {
    await start();
    const main = screen.getByRole('main');
    expect(main.className).toContain('fade-top');
    expect(main.hasAttribute('data-scrolled')).toBe(false);
    const scrollTo = (top: number) => {
      Object.defineProperty(main, 'scrollTop', { configurable: true, value: top });
      fireEvent.scroll(main);
    };
    scrollTo(120);
    expect(main.hasAttribute('data-scrolled')).toBe(true);
    scrollTo(0);
    expect(main.hasAttribute('data-scrolled')).toBe(false);
  });
});

describe('AppShell wheel outside the page (#103)', () => {
  async function setup() {
    await start();
    const main = screen.getByRole('main');
    const scrollBy = vi.fn();
    main.scrollBy = scrollBy;
    return { main, scrollBy };
  }

  it('a wheel over the header or menu scrolls the page', async () => {
    const { scrollBy } = await setup();
    fireEvent.wheel(screen.getByRole('banner'), { deltaY: 100 });
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 100 });
    fireEvent.wheel(teamLink()!, { deltaY: -3, deltaMode: 1 });
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -48 });
    // Below a menu that ends with its content (aurora)
    fireEvent.wheel(screen.getByRole('complementary').parentElement!, { deltaY: 20 });
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 20 });
    expect(scrollBy).toHaveBeenCalledTimes(3);
  });

  it('leaves the page, zoom, Shift+wheel and open dropdowns alone', async () => {
    const { main, scrollBy } = await setup();
    const header = screen.getByRole('banner');
    fireEvent.wheel(main, { deltaY: 100 });
    fireEvent.wheel(header, { deltaY: 100, ctrlKey: true });
    fireEvent.wheel(header, { deltaY: 100, shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Language' }));
    fireEvent.wheel(screen.getByRole('menu'), { deltaY: 100 });
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it('a menu that overflows scrolls first, then the page', async () => {
    const { scrollBy } = await setup();
    const aside = screen.getByRole('complementary');
    Object.defineProperties(aside, {
      scrollHeight: { value: 500 },
      clientHeight: { value: 300 },
      scrollTop: { value: 0, writable: true },
    });
    fireEvent.wheel(teamLink()!, { deltaY: 100 });
    expect(scrollBy).not.toHaveBeenCalled();
    aside.scrollTop = 200;
    fireEvent.wheel(teamLink()!, { deltaY: 100 });
    expect(scrollBy).toHaveBeenCalledWith({ top: 100 });
  });
});

describe('AppShell page morph (#152)', () => {
  const layer = (name: string) => document.querySelectorAll(`[data-morph-layer="${name}"]`);
  const leftovers = () =>
    document.querySelectorAll(
      '[data-morph-layer], [data-morph-stage], [data-morphing], [data-morph-shell]',
    );
  const reduced = (matches: boolean) =>
    vi.stubGlobal('matchMedia', () => ({
      matches,
      addEventListener() {},
      removeEventListener() {},
    }));

  /**
   * A move drops its old picture and ends by timers, 0.4 and 1.1 s after it starts, which a loaded
   * machine reaches while a query is still looking for its element (#243): both are held until the
   * test ends the move.
   */
  let ends: (() => void)[] = [];
  const end = () => act(() => ends.splice(0).forEach((finish) => finish()));

  /** jsdom has no layout and no animations: every element is a visible 100 px box. */
  beforeEach(() => {
    ends = [];
    const later = window.setTimeout.bind(window);
    vi.spyOn(window, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      // morphDom.ts: the old picture goes after `OUT + 40`, the move after `ms + SETTLE_MS`
      if (ms !== 0.42 * MORPH_MS + 40 && ms !== MORPH_MS + SETTLE_MS) return later(fn, ms);
      ends.push(fn);
      return 0;
    }) as typeof window.setTimeout);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.isConnected ? new DOMRect(10, 10, 100, 100) : new DOMRect();
    });
    Element.prototype.animate = vi.fn(() => ({ cancel() {} }) as unknown as Animation);
  });
  afterEach(() => {
    vi.mocked(window.setTimeout).mockRestore();
    Reflect.deleteProperty(Element.prototype, 'animate');
    window.innerWidth = 1024;
  });
  const go = async (name: string, path: string) => {
    fireEvent.click(screen.getByRole('link', { name }));
    await waitFor(() => expect(window.location.pathname).toBe(path));
    // `hidden`: a click closes the phone's menu
    await waitFor(() =>
      expect(screen.getByRole('link', { name, hidden: true })).toHaveClass('text-primary'),
    );
  };

  it('cards flow on a menu click and on Back, not on first load, and leave nothing behind', async () => {
    await start();
    await screen.findByRole('heading', { level: 1, name: 'Stock' });
    expect(leftovers()).toHaveLength(0);

    await go('Settings', '/settings');
    expect(layer('goo')).toHaveLength(1);
    expect(layer('goo')[0]!.querySelectorAll('[data-morph-blob]').length).toBeGreaterThan(1);
    expect(layer('old')[0]).toHaveAttribute('inert');
    expect(layer('old')[0]).toHaveAttribute('aria-hidden', 'true');
    expect(layer('old')[0]!.querySelector('[id], [name]')).toBeNull();
    // The new page is there and reachable during the move
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Settings');
    end();
    expect(leftovers()).toHaveLength(0);

    act(() => window.history.back());
    await waitFor(() => expect(layer('goo')).toHaveLength(1));
    // After a finished move the next one starts from the page's cards again: shapes replace them
    expect(layer('old')[0]!.querySelector('[data-morph-shell]')).not.toBeNull();
    end();
    expect(leftovers()).toHaveLength(0);
  });

  it('fast clicks: only the last move runs', async () => {
    await start();
    await screen.findByRole('heading', { level: 1, name: 'Stock' });
    await go('Settings', '/settings');
    await go('Stock', '/stock');
    await go('Settings', '/settings');
    expect(layer('goo')).toHaveLength(1);
    expect(layer('old')).toHaveLength(1);
    end();
    expect(leftovers()).toHaveLength(0);
  });

  it('phone: one card without the goo filter', async () => {
    window.innerWidth = 390;
    await start('Open menu');
    await screen.findByRole('heading', { level: 1, name: 'Stock' });
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await go('Settings', '/settings');
    expect(layer('goo')).toHaveLength(1);
    expect(layer('goo')[0]!.querySelectorAll('[data-morph-blob]')).toHaveLength(1);
    expect(layer('goo')[0]!.querySelector('filter')).toBeNull();
  });

  it('no morph for the open menu item or with reduced motion; a tab morphs only its panel (#156)', async () => {
    await start('Close menu', '/team');
    await screen.findByRole('tab', { name: 'Schedule' });
    await go('Dispatcher', '/team');
    expect(leftovers()).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Schedule' }));
    await waitFor(() => expect(window.location.pathname).toBe('/team/schedule'));
    expect(layer('goo')).toHaveLength(1);
    expect(layer('old')[0]!.querySelector('[role="tablist"]')).toBeNull();
    expect(layer('title')).toHaveLength(0);
    end();
    expect(leftovers()).toHaveLength(0);
    reduced(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Plan' }));
    await waitFor(() => expect(window.location.pathname).toBe('/team'));
    expect(leftovers()).toHaveLength(0);
    await go('Settings', '/settings');
    expect(leftovers()).toHaveLength(0);
  });

  it('another menu item starts at the top, a tab of the same one keeps the scroll', async () => {
    await start();
    const main = screen.getByRole('main');
    main.scrollTop = 300;
    fireEvent.scroll(main);
    await go('Dispatcher', '/team');
    await waitFor(() => expect(main.scrollTop).toBe(0));
    expect(main.hasAttribute('data-scrolled')).toBe(false);
    main.scrollTop = 200;
    fireEvent.click(await screen.findByRole('tab', { name: 'Schedule' }));
    await waitFor(() => expect(window.location.pathname).toBe('/team/schedule'));
    expect(main.scrollTop).toBe(200);
  });
});

describe('AppShell menu morph (#171)', () => {
  const layers = () => document.querySelectorAll('[data-morph-layer="menu"]');
  const leftovers = () =>
    document.querySelectorAll('[data-morph-layer], [data-morph-shell], [data-menu-door]');
  const toggle = () => fireEvent.click(screen.getByRole('button', { name: /(Open|Close) menu/ }));
  const animate = vi.fn((..._args: unknown[]) => ({ cancel() {} }) as unknown as Animation);

  beforeEach(() => {
    animate.mockClear();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return this.isConnected ? new DOMRect(10, 10, 100, 100) : new DOMRect();
    });
    Element.prototype.animate = animate as unknown as Element['animate'];
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate');
    window.innerWidth = 1024;
  });
  /** Delays of the menu links' own animations, top to bottom. */
  const linkDelays = () =>
    [...document.querySelectorAll('nav > *')].map((el) => {
      const i = animate.mock.contexts.indexOf(el as never);
      return (animate.mock.calls[i]?.[1] as KeyframeAnimationOptions | undefined)?.delay as number;
    });

  it('desktop: the card grows out of the button and returns, links one after another, nothing on load', async () => {
    await start();
    expect(layers()).toHaveLength(0);

    toggle();
    expect(teamLink()).toBeNull(); // out of reach at once
    expect(layers()).toHaveLength(1);
    expect(layers()[0]).toHaveAttribute('aria-hidden', 'true');
    expect(layers()[0]!.querySelector('filter')).not.toBeNull();
    expect(layers()[0]!.querySelectorAll('[data-morph-blob]').length).toBeGreaterThan(1);
    // Only empty shapes go through the filter
    expect(layers()[0]!.textContent!.trim()).toBe('');
    await waitFor(() => expect(leftovers()).toHaveLength(0));

    animate.mockClear();
    toggle();
    expect(teamLink()).not.toBeNull(); // and usable at once
    expect(layers()).toHaveLength(1);
    const delays = linkDelays();
    expect(delays.length).toBeGreaterThan(2);
    expect(delays[1]).toBeGreaterThan(delays[0]!);
    expect(delays[2]).toBeGreaterThan(delays[1]!);
    await waitFor(() => expect(leftovers()).toHaveLength(0));
  });

  it('fast clicks: one move, the state of the last click, nothing left behind', async () => {
    await start();
    for (let i = 0; i < 5; i++) {
      toggle();
      expect(layers()).toHaveLength(1);
    }
    expect(teamLink()).toBeNull();
    await waitFor(() => expect(leftovers()).toHaveLength(0));
    expect(teamLink()).toBeNull();
  });

  it('phone: one shape without the goo filter', async () => {
    window.innerWidth = 390;
    await start('Open menu');
    expect(layers()).toHaveLength(0);
    toggle();
    expect(layers()).toHaveLength(1);
    expect(layers()[0]!.querySelectorAll('[data-morph-blob]')).toHaveLength(1);
    expect(layers()[0]!.querySelector('filter')).toBeNull();
    fireEvent.click(teamLink()!);
    expect(teamLink()).toBeNull();
    await waitFor(() => expect(leftovers()).toHaveLength(0));
  });

  // Two half-clear surfaces over the dim area add up to less than one: a dark blink (#251)
  it.each([
    ['phone', 390, 'Open menu'],
    ['desktop', 1024, 'Close menu'],
  ])('%s: the card is opaque before the shape under it fades', async (_name, width, label) => {
    window.innerWidth = width;
    await start(label);
    if (label === 'Close menu') {
      toggle();
      await waitFor(() => expect(leftovers()).toHaveLength(0));
    }
    const card = document.querySelector('aside')!;
    const shells: (string | undefined)[] = [];
    animate.mockImplementation(function (this: unknown, ...args: unknown[]) {
      const el = this as HTMLElement;
      if (el.dataset.morphLayer === 'menu' && 'opacity' in (args[0] as object)) {
        shells.push(card.dataset.morphShell);
      }
      return { cancel() {} } as unknown as Animation;
    });
    toggle();
    await waitFor(() => expect(leftovers()).toHaveLength(0));
    expect(shells).toEqual([undefined]);
  });

  it('reduced motion: at once', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    await start();
    toggle();
    expect(layers()).toHaveLength(0);
    expect(teamLink()).toBeNull();
    toggle();
    expect(teamLink()).not.toBeNull();
  });

  it('is shorter than the page switch', async () => {
    const { MENU_MORPH_MS, MORPH_MS } = await import('@/lib/morph');
    expect(MENU_MORPH_MS).toBeLessThan(MORPH_MS);
  });
});
