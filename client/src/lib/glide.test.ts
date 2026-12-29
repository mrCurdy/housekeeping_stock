import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { glideBy, glideTo } from './glide';

let el: HTMLElement;
let reduced = false;
let now = 0;
let frames: FrameRequestCallback[] = [];
/** One picture on the screen, 16 ms later. */
const frame = () => {
  now += 16;
  const due = frames;
  frames = [];
  due.forEach((f) => f(now));
};
const run = (n = 200) => {
  for (let i = 0; i < n && frames.length; i++) frame();
};

beforeEach(() => {
  reduced = false;
  now = 0;
  frames = [];
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
  Element.prototype.animate = vi.fn() as unknown as Element['animate'];
  el = document.createElement('div');
  Object.defineProperties(el, { scrollWidth: { value: 1000 }, clientWidth: { value: 400 } });
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.unstubAllGlobals();
});

describe('glide (#158)', () => {
  it('sets off softly, slows down and stops exactly there', () => {
    glideTo(el, 300);
    expect(el.scrollLeft).toBe(0);
    const way: number[] = [];
    while (frames.length && way.length < 200) {
      frame();
      way.push(el.scrollLeft);
    }
    expect(el.scrollLeft).toBe(300);
    expect(way.length).toBeGreaterThan(15);
    expect(way).toEqual([...way].sort((a, b) => a - b)); // never back
  });

  it('wheel notches add up, never past the ends', () => {
    glideBy(el, 100);
    frame();
    glideBy(el, 100);
    run();
    expect(el.scrollLeft).toBe(200);
    glideBy(el, 5000);
    run();
    expect(el.scrollLeft).toBe(600);
  });

  it('a hand on it, or anyone else scrolling it, wins', () => {
    glideTo(el, 300);
    frame();
    frame();
    el.dispatchEvent(new Event('pointerdown'));
    expect(frames).toHaveLength(0);

    glideTo(el, 300);
    frame();
    el.scrollLeft = 550;
    run();
    expect(el.scrollLeft).toBe(550);
  });

  it('reduced motion: at once', () => {
    reduced = true;
    glideTo(el, 300);
    expect(el.scrollLeft).toBe(300);
    glideBy(el, 50);
    expect(el.scrollLeft).toBe(350);
    expect(frames).toHaveLength(0);
  });
});
