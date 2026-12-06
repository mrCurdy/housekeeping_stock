import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDragAutoScroll } from './useDragAutoScroll';

const BOARD = 'application/x-team-task';

/** A scrollable column at top 100 … bottom 500 with room to scroll both ways. */
function column() {
  const el = document.createElement('div');
  el.style.overflowY = 'auto';
  Object.defineProperty(el, 'scrollHeight', { value: 2000 });
  Object.defineProperty(el, 'clientHeight', { value: 400 });
  el.getBoundingClientRect = () =>
    ({ top: 100, bottom: 500, left: 0, right: 300, height: 400, width: 300 }) as DOMRect;
  el.scrollTop = 500;
  const child = document.createElement('p');
  el.appendChild(child);
  document.body.appendChild(el);
  return { el, child };
}

function fire(type: string, target: EventTarget, clientY: number, types: string[] = [BOARD]) {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { clientX: 10, clientY, dataTransfer: { types } });
  target.dispatchEvent(e);
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'setTimeout'],
  });
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
  window.scrollBy = vi.fn() as typeof window.scrollBy;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('useDragAutoScroll', () => {
  it("a board dragover near a column's bottom edge scrolls that column down; near the top scrolls up", () => {
    renderHook(() => useDragAutoScroll([BOARD]));
    const { el, child } = column();
    fire('dragover', child, 490);
    vi.advanceTimersByTime(100);
    expect(el.scrollTop).toBeGreaterThan(500);
    const after = el.scrollTop;
    fire('dragover', child, 110);
    vi.advanceTimersByTime(100);
    expect(el.scrollTop).toBeLessThan(after);
    expect(window.scrollBy).not.toHaveBeenCalled();
  });

  it('near the window edge with no scrollable column under it scrolls the window', () => {
    renderHook(() => useDragAutoScroll([BOARD]));
    const plain = document.createElement('div');
    document.body.appendChild(plain);
    fire('dragover', plain, 790);
    vi.advanceTimersByTime(100);
    expect(window.scrollBy).toHaveBeenCalledWith(0, expect.any(Number));
    expect(vi.mocked(window.scrollBy).mock.calls[0]![1]).toBeGreaterThan(0);
    vi.mocked(window.scrollBy).mockClear();
    fire('dragover', plain, 5);
    vi.advanceTimersByTime(100);
    expect(vi.mocked(window.scrollBy).mock.calls[0]![1]).toBeLessThan(0);
  });

  it('stops on drop / dragend; ignores drags without board data', () => {
    renderHook(() => useDragAutoScroll([BOARD]));
    const { el, child } = column();
    fire('dragover', child, 490);
    fire('drop', child, 490);
    vi.advanceTimersByTime(100);
    expect(el.scrollTop).toBe(500);

    fire('dragover', child, 490);
    fire('dragend', child, 490);
    vi.advanceTimersByTime(100);
    expect(el.scrollTop).toBe(500);

    fire('dragover', child, 490, ['Files']);
    vi.advanceTimersByTime(100);
    expect(el.scrollTop).toBe(500);
  });

  it('does not block the drop target: dragover is neither cancelled nor stopped', () => {
    renderHook(() => useDragAutoScroll([BOARD]));
    const { child } = column();
    const seen = vi.fn();
    child.addEventListener('dragover', (e) => seen(e.defaultPrevented));
    fire('dragover', child, 490);
    expect(seen).toHaveBeenCalledWith(false);
  });
});
