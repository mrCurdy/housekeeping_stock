import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Reflow } from './reflow';

let root: HTMLElement;
let animate: ReturnType<typeof vi.fn>;

/** A tile at (x, y); jsdom has no layout. */
function tile(name: string, x: number, y: number) {
  const el = document.createElement('button');
  el.className = 'tile';
  el.textContent = name;
  place(el, x, y);
  root.append(el);
  return el;
}
function place(el: HTMLElement, x: number, y: number) {
  for (const [key, value] of Object.entries({ offsetLeft: x, offsetTop: y })) {
    Object.defineProperty(el, key, { value, configurable: true });
  }
}
const played = () =>
  animate.mock.contexts.map((el, i) => [
    (el as HTMLElement).textContent,
    Object.keys(animate.mock.calls[i]![0] as object).join(),
  ]);

beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
  animate = vi.fn(() => ({ cancel: vi.fn(), onfinish: null }));
  Element.prototype.animate = animate as unknown as Element['animate'];
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  root.remove();
  vi.unstubAllGlobals();
});

describe('reflow', () => {
  it('the first look plays nothing; tiles that moved travel, the others stay', () => {
    const a = tile('a', 0, 0);
    tile('b', 80, 0);
    const reflow = new Reflow(root, '.tile');
    reflow.update({ full: true })();
    expect(animate).not.toHaveBeenCalled();

    place(a, 0, 80);
    reflow.update({ full: true })();
    expect(played()).toEqual([['a', 'translate']]);
    expect(animate.mock.calls[0]![0]).toEqual({ translate: ['0px -80px', '0px 0px'] });
    // nothing new: a move that runs is left alone
    reflow.update({ full: true })();
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('new tiles grow in; gone ones shrink as dead copies that are removed', () => {
    tile('a', 0, 0);
    const b = tile('b', 80, 0);
    const reflow = new Reflow(root, '.tile');
    reflow.update({ full: true })();
    b.remove();
    tile('c', 80, 0);
    reflow.update({ full: true })();
    expect(played()).toEqual([
      ['c', 'opacity,scale'],
      ['b', 'opacity,scale'],
    ]);
    const copy = root.querySelector('[data-reflow-gone]');
    expect(copy).toHaveAttribute('inert');
    expect(copy).toHaveAttribute('aria-hidden', 'true');
    // a copy is not a tile
    reflow.update({ full: true })();
    expect(animate).toHaveBeenCalledTimes(2);
    reflow.stop();
    expect(root.querySelector('[data-reflow-gone]')).toBeNull();
  });

  it('skipped tiles neither come nor go; reduced motion plays nothing', () => {
    const a = tile('a', 0, 0);
    const b = tile('b', 80, 0);
    const reflow = new Reflow(root, '.tile');
    reflow.update({ full: false })();
    a.remove();
    reflow.update({ full: false, skip: (el) => el === a })();
    expect(animate).not.toHaveBeenCalled();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    place(b, 0, 0);
    reflow.update({ full: false })();
    expect(animate).not.toHaveBeenCalled();
  });
});
