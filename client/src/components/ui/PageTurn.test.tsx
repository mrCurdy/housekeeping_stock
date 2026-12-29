import { act, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Card } from './Card';
import { PageTurn, TurnText } from './PageTurn';

let reduced = false;
let shift = 0;
const animate = vi.fn((..._args: unknown[]) => ({ cancel() {} }) as unknown as Animation);

/** jsdom has no layout: everything is 400 px wide. */
beforeEach(() => {
  reduced = false;
  shift = 0;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') && reduced,
  }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, 400, 300),
  );
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const style = real(el, pseudo);
    return new Proxy(style, {
      get: (at, key) => {
        if (key === 'translate') return `${shift}px 0px`;
        const value: unknown = Reflect.get(at, key);
        return typeof value === 'function' ? value.bind(at) : value;
      },
    });
  });
  animate.mockClear();
  Element.prototype.animate = animate as unknown as Element['animate'];
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  window.innerWidth = 1024;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const page = (day: string, room = 0) => (
  <div>
    <main>
      <PageTurn at={[day, room]}>
        <Card>
          <p>Figures of {day}</p>
          <input aria-label="Figure" />
        </Card>
        <Card data-turn="still">
          <p>Overview</p>
        </Card>
      </PageTurn>
    </main>
  </div>
);
/** Who slid from where to where, in px; the dead copies apart. */
const slides = (old: boolean) =>
  animate.mock.calls.flatMap(([frames], i) => {
    const el = animate.mock.contexts[i] as unknown as HTMLElement;
    const way = (frames as { translate?: string[] }).translate;
    if (!way || !!el.closest('[inert]') !== old) return [];
    return [[el.textContent, ...way.map((v) => parseFloat(v))]];
  });
const layers = () => document.querySelectorAll('[data-morph-layer]');
const leftovers = () =>
  document.querySelectorAll(
    '[data-morph-layer], [data-morph-shell], [data-turn-clip], [data-morphing]',
  );

describe('PageTurn (#158)', () => {
  it('a later day comes from the right, the old one leaves on the left', async () => {
    const { rerender } = render(page('2026-05-01'));
    expect(animate).not.toHaveBeenCalled();
    rerender(page('2026-05-02'));
    expect(slides(false)).toContainEqual(['Figures of 2026-05-02', 400, 0]);
    expect(slides(true)).toContainEqual(['Figures of 2026-05-01', 0, -400]);
    expect(document.querySelector('filter')).not.toBeNull();
    // the real page is there at once
    const field = within(screen.getByRole('main')).getByLabelText('Figure');
    field.focus();
    expect(field).toHaveFocus();
    await waitFor(() => expect(leftovers()).toHaveLength(0), { timeout: 3000 });
    expect(field).toHaveFocus();
  });

  it('an earlier day comes from the left; the same day turns nothing', () => {
    const { rerender } = render(page('2026-05-01'));
    rerender(page('2026-05-01'));
    expect(animate).not.toHaveBeenCalled();
    rerender(page('2026-04-30'));
    expect(slides(false)).toContainEqual(['Figures of 2026-04-30', -400, 0]);
    expect(slides(true)).toContainEqual(['Figures of 2026-05-01', 0, 400]);
  });

  it('the first part that differs gives the direction', () => {
    const { rerender } = render(page('2026-05-01', 2));
    rerender(page('2026-05-01', 1));
    expect(slides(false)).toContainEqual(['Figures of 2026-05-01', -400, 0]);
    animate.mockClear();
    rerender(page('2026-05-02', 0));
    expect(slides(false)[0]!.slice(1)).toEqual([400, 0]);
  });

  it('what does not depend on the day stays, and is not in the picture twice', () => {
    const { rerender } = render(page('2026-05-01'));
    rerender(page('2026-05-02'));
    expect([...slides(false), ...slides(true)].map(([text]) => text)).not.toContain('Overview');
    const copy = document.querySelector<HTMLElement>(
      '[data-morph-layer="old"] [data-turn="still"]',
    )!;
    expect(copy.style.visibility).toBe('hidden');
  });

  it('another click on the way goes on from where the content is', () => {
    const { rerender } = render(page('2026-05-01'));
    rerender(page('2026-05-02'));
    animate.mockClear();
    shift = 100;
    rerender(page('2026-05-03'));
    expect(slides(true)).toContainEqual(['Figures of 2026-05-02', 100, -400]);
    expect(slides(false)).toContainEqual(['Figures of 2026-05-03', 500, 0]);
    expect(layers()).toHaveLength(2);
  });

  it('clicked fast, the page on show is still in the card, not queued up beside it', () => {
    const { rerender } = render(page('2026-05-01'));
    rerender(page('2026-05-02'));
    animate.mockClear();
    shift = 390; // the new page has only set off
    rerender(page('2026-05-03'));
    expect(slides(true)).toContainEqual(['Figures of 2026-05-02', 120, -400]);
    expect(slides(false)).toContainEqual(['Figures of 2026-05-03', 520, 0]);
  });

  it('a phone has no goo', () => {
    window.innerWidth = 390;
    const { rerender } = render(page('2026-05-01'));
    rerender(page('2026-05-02'));
    expect(slides(false)).toContainEqual(['Figures of 2026-05-02', 400, 0]);
    expect(document.querySelector('filter')).toBeNull();
  });

  it('reduced motion: at once', () => {
    reduced = true;
    const { rerender } = render(page('2026-05-01'));
    rerender(page('2026-05-02'));
    expect(animate).not.toHaveBeenCalled();
    expect(layers()).toHaveLength(0);
  });

  it('TurnText: the old text leaves, the new one comes; fast changes leave no copies', () => {
    const text = (at: string) => <TurnText at={at}>day {at}</TurnText>;
    const { rerender, container } = render(text('2026-05-01'));
    rerender(text('2026-05-02'));
    rerender(text('2026-05-03'));
    const copies = container.querySelectorAll('[inert]');
    expect([...copies].map((c) => c.textContent)).toEqual(['day 2026-05-02']);
    expect(animate.mock.calls.at(-2)![0]).toEqual({
      translate: ['calc(100% + 1rem) 0px', '0px 0px'],
    });
    const last = animate.mock.results.at(-1)!.value as Animation;
    act(() => last.onfinish!({} as AnimationPlaybackEvent));
    expect(container.querySelector('[inert]')).toBeNull();
  });
});
