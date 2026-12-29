import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dragOffset, Flow, quietFlow } from './flow';

let root: HTMLElement;
let flow: Flow | undefined;
let animate: ReturnType<typeof vi.fn>;

/** jsdom has no layout: the place and size are given. */
function place(el: HTMLElement, y: number, h = 40, w = 300) {
  const layout = { offsetLeft: 0, offsetTop: y, offsetWidth: w, offsetHeight: h };
  for (const [key, value] of Object.entries(layout)) {
    Object.defineProperty(el, key, { value, configurable: true });
  }
}
function add(tag: string, name: string, y: number, parent: Element = root) {
  const el = document.createElement(tag);
  el.textContent = name;
  place(el, y);
  parent.append(el);
  return el;
}
const start = (full = true) => {
  flow = new Flow(root, () => full);
};
/** The watcher answers in a microtask, before the browser paints. */
const settle = () => Promise.resolve();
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
  flow?.destroy();
  flow = undefined;
  Reflect.deleteProperty(Element.prototype, 'animate');
  root.remove();
  vi.unstubAllGlobals();
});

describe('flow (#156)', () => {
  it('rows travel to their new places, new ones grow in, gone ones leave a dead copy', async () => {
    const a = add('li', 'a', 0);
    const b = add('li', 'b', 40);
    start();
    expect(animate).not.toHaveBeenCalled();
    a.remove();
    place(b, 0);
    add('li', 'c', 40);
    await settle();
    expect(played()).toEqual([
      ['b', 'translate'],
      ['c', 'opacity,scale'],
      ['a', 'opacity,scale'],
    ]);
    expect(animate.mock.calls[0]![0]).toEqual({ translate: ['0px 40px', '0px 0px'] });
    const copy = root.querySelector('[data-flow-gone]');
    expect(copy).toHaveAttribute('inert');
    // its own copies start nothing new
    await settle();
    expect(animate).toHaveBeenCalledTimes(3);
  });

  it('a row moves only relative to the card it is in', async () => {
    const card = add('div', '', 100);
    card.dataset.morph = 'card';
    const row = add('li', 'row', 100, card);
    start();
    place(card, 200);
    place(row, 200);
    add('span', 'x', 0).dataset.flow = 'off';
    await settle();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(card);
  });

  it('a full-screen sheet opened in a dialog leaves the blocks around it alone (#157)', async () => {
    const dialog = add('dialog', '', 0) as HTMLDialogElement;
    dialog.open = true;
    const block = add('div', '', 0, dialog);
    add('div', 'title', 0, block);
    add('ul', 'rows', 0, block);
    start();
    const sheet = add('div', '', 0, block);
    sheet.className = 'fixed inset-0';
    sheet.setAttribute('role', 'dialog');
    add('div', 'photo', 0, sheet).dataset.morph = 'card';
    await settle();
    sheet.remove();
    await settle();
    expect(animate).not.toHaveBeenCalled();
    expect(root.querySelector('[data-flow-gone]')).toBeNull();
  });

  it('a card flows to its new size, also on a phone', async () => {
    const card = add('div', '', 0);
    card.dataset.morph = 'card';
    start(false);
    place(card, 0, 200);
    add('li', 'row', 0, card);
    await settle();
    const call = animate.mock.calls.find(([, o]) => (o as KeyframeAnimationOptions).pseudoElement)!;
    expect(call[0]).toEqual({ width: ['300px', '300px'], height: ['40px', '200px'] });
    expect(card).toHaveAttribute('data-flow-shape');
  });

  it('the same thing rebuilt in another list travels there', async () => {
    const [one, two] = [add('ul', '', 0), add('ul', '', 100)];
    const row = add('li', 'task', 0, one);
    row.dataset.flowId = 't1';
    start();
    row.remove();
    add('li', 'task', 100, two).dataset.flowId = 't1';
    await settle();
    expect(played()).toEqual([['task', 'translate']]);
    expect(animate.mock.calls[0]![0]).toEqual({ translate: ['0px -100px', '0px 0px'] });
  });

  it('a dropped row glides from where it was held; nothing runs while it is dragged', async () => {
    const row = add('li', 'a', 0);
    start();
    row.style.transform = 'translateY(30px)';
    await settle();
    expect(animate).not.toHaveBeenCalled();
    row.style.transform = '';
    await settle();
    expect(animate.mock.calls[0]![0]).toEqual({ translate: ['0px 30px', '0px 0px'] });
    expect(dragOffset('transform: translate(3px, -4.5px); z-index: 10;')).toEqual({
      x: 3,
      y: -4.5,
    });
    expect(dragOffset('width: 3px')).toBeUndefined();
  });

  it('drop targets stay put during a native drag', async () => {
    const a = add('li', 'a', 0);
    start();
    a.dispatchEvent(new Event('dragstart', { bubbles: true }));
    place(a, 40);
    add('li', 'b', 0);
    await settle();
    expect(animate).not.toHaveBeenCalled();
    a.dispatchEvent(new Event('drop', { bubbles: true }));
    place(a, 80);
    add('li', 'c', 0);
    await settle();
    expect(played()).toContainEqual(['a', 'translate']);
  });

  it('the mark flows from the old toggle to the chosen one and is then gone', async () => {
    const group = add('div', '', 0);
    group.setAttribute('role', 'group');
    const [a, b] = [add('button', 'a', 0, group), add('button', 'b', 0, group)];
    a.setAttribute('aria-pressed', 'true');
    b.setAttribute('aria-pressed', 'false');
    b.style.backgroundColor = 'rgb(1, 2, 3)';
    start();
    a.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-pressed', 'true');
    await settle();
    expect(group.querySelectorAll('[data-flow-pill]')).toHaveLength(1);
    expect(b).toHaveAttribute('data-flow-mark');
    (animate.mock.results[0]!.value as Animation).onfinish!({} as AnimationPlaybackEvent);
    expect(group.querySelector('[data-flow-pill]')).toBeNull();
    expect(b).not.toHaveAttribute('data-flow-mark');
  });

  it('out of sight, quiet areas and reduced motion: nothing plays', async () => {
    const far = add('li', 'far', 5000);
    const box = add('div', '', 0);
    const row = add('li', 'row', 0, box);
    start();
    place(far, 6000);
    quietFlow(box);
    place(row, 40);
    add('li', 'new', 0, box);
    await settle();
    expect(animate).not.toHaveBeenCalled();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    add('li', 'x', 0);
    await settle();
    expect(animate).not.toHaveBeenCalled();
  });
});
