import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@/game/engine';
import { loadSaved } from '@/game/storage';
import { Device } from './Device';

const onKey = vi.fn();
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const key = (name: string) => screen.getByRole('button', { name });
const show = () => render(<Device engine={createEngine([], loadSaved(), 1)} onKey={onKey} />);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  onKey.mockReset();
});

describe('Game keys', () => {
  it('repeats a held arrow until it is released', () => {
    show();
    fireEvent.pointerDown(key('Left'));
    expect(onKey.mock.calls).toEqual([['left']]);
    wait(600);
    const held = onKey.mock.calls.length;
    expect(held).toBeGreaterThan(3);
    fireEvent.pointerUp(key('Left'));
    wait(600);
    expect(onKey).toHaveBeenCalledTimes(held);
  });

  it.each(['pointerCancel', 'pointerLeave', 'lostPointerCapture'] as const)(
    'releases the key on %s',
    (event) => {
      show();
      fireEvent.pointerDown(key('Down'));
      expect(key('Down')).toHaveAttribute('data-pressed');
      fireEvent[event](key('Down'));
      expect(key('Down')).not.toHaveAttribute('data-pressed');
      wait(600);
      expect(onKey).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps two fingers apart: Rotate acts once while an arrow stays held', () => {
    show();
    fireEvent.pointerDown(key('Right'));
    fireEvent.pointerDown(key('Rotate'));
    wait(600);
    fireEvent.pointerUp(key('Rotate'));
    const before = onKey.mock.calls.length;
    wait(200);
    expect(onKey.mock.calls.length).toBeGreaterThan(before);
    expect(onKey.mock.calls.filter(([b]) => b === 'rotate')).toHaveLength(1);
  });

  it('acts once for a keyboard click, and not twice for a tap', () => {
    show();
    fireEvent.click(key('Start/Pause'), { detail: 0 });
    fireEvent.pointerDown(key('Reset'));
    fireEvent.pointerUp(key('Reset'));
    fireEvent.click(key('Reset'), { detail: 1 });
    expect(onKey.mock.calls).toEqual([['start'], ['reset']]);
  });

  it('shows the key under each key name, the Arrows/WASD centre, Space on Rotate', () => {
    show();
    const hints: [string, string][] = [
      ['Rotate', 'Space'],
      ['Start/Pause', 'Enter · P'],
      ['Sound', 'M'],
      ['On/Off', 'O'],
      ['Reset', 'R'],
    ];
    for (const [name, hint] of hints) {
      const shown = within(key(name)).getByText(hint);
      // only where there is a mouse, and not part of the key's name
      expect(shown).toHaveClass('hidden', 'pointer-fine:block');
      expect(shown).toHaveAttribute('aria-hidden', 'true');
    }
    for (const word of ['Arrows', 'WASD']) {
      expect(screen.getByText(word).closest('[aria-hidden]')).toHaveClass(
        'hidden',
        'pointer-fine:flex',
      );
    }
  });

  it('stops repeating when the page is left', () => {
    const { unmount } = show();
    fireEvent.pointerDown(key('Left'));
    unmount();
    wait(600);
    expect(onKey).toHaveBeenCalledTimes(1);
  });
});
