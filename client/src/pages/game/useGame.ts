import { useCallback, useEffect, useRef, useState } from 'react';
import {
  advance,
  createEngine,
  pause,
  press,
  type Button,
  type Engine,
  type Game,
} from '@/game/engine';
import { createPlayer } from '@/game/sound';
import { loadSaved, storeSaved } from '@/game/storage';

/** What covers the game: an open dialog or sheet, a dropdown menu, the phone's app menu. */
const OVERLAY = 'dialog[open], [role="dialog"], [role="menu"], [data-overlay]';
const overlayOpen = () => document.querySelector(OVERLAY) !== null;

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)');

/** `KeyboardEvent.code`, so the letters work in any keyboard layout. */
const KEYS: Record<string, Button> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
  Space: 'rotate',
  KeyZ: 'rotate',
  Enter: 'start',
  NumpadEnter: 'start',
  KeyP: 'start',
  KeyM: 'sound',
  KeyR: 'reset',
  KeyO: 'power',
};

/** The arrows and WASD: the keys that repeat while held. */
const MOVES = /^(Arrow|Key[WASD]$)/;

/** A focused control keeps these for itself: its own click, and only once. */
const ACTIVATION = new Set(['Space', 'Enter', 'NumpadEnter']);
const CONTROL = 'button, a[href], input, select, textarea, [contenteditable="true"]';

/** Whether anything on screen differs (the time collected towards the next tick doesn't). */
const changed = (a: Engine, b: Engine) =>
  a.mode !== b.mode ||
  a.frame !== b.frame ||
  a.run !== b.run ||
  a.saved !== b.saved ||
  a.reduced !== b.reduced ||
  a.game !== b.game ||
  a.variant !== b.variant;

/**
 * The device of this visit: its buttons, the loop, the keyboard, the sound and the pauses. Only
 * `saved` (the records and settings) outlives the page.
 */
export function useGame(games: readonly Game[]) {
  const [engine, setEngine] = useState(() => ({
    ...createEngine(games, loadSaved(), Date.now()),
    reduced: reducedMotion()?.matches === true,
  }));
  // The engine moves in the ref (its random generator must not run twice), the state shows it
  const current = useRef(engine);

  const [player] = useState(createPlayer);

  /** `pressed` = a button did it: only then may the audio context be made. */
  const update = useCallback(
    (change: (e: Engine) => Engine, pressed = false) => {
      const before = current.current;
      const next = change(before);
      current.current = next;
      if (next.saved !== before.saved) storeSaved(next.saved);
      if (next.saved.sound) {
        if (pressed) player.unlock();
        if (next.cue && next.cue !== before.cue) player.play(next.cue.name);
      }
      if (changed(before, next)) setEngine(next);
    },
    [player],
  );
  const onKey = useCallback((button: Button) => update((e) => press(e, button), true), [update]);

  useEffect(() => {
    // iOS unlocks audio when a finger lifts, not when it goes down
    window.addEventListener('pointerup', player.resume);
    return () => {
      window.removeEventListener('pointerup', player.resume);
      player.close();
    };
  }, [player]);

  useEffect(() => {
    const query = reducedMotion();
    if (!query) return;
    const follow = () => update((e) => ({ ...e, reduced: query.matches }));
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [update]);

  const ticking = engine.mode !== 'off' && engine.mode !== 'pause';
  useEffect(() => {
    if (!ticking) return;
    let last: number | undefined;
    let request = window.requestAnimationFrame(function frame(now) {
      const passed = last === undefined ? 0 : now - last;
      last = now;
      update((e) => advance(e, passed));
      request = window.requestAnimationFrame(frame);
    });
    return () => window.cancelAnimationFrame(request);
  }, [ticking, update]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { code, target } = event;
      const button = KEYS[code];
      if (!button || event.ctrlKey || event.metaKey || event.altKey || overlayOpen()) return;
      if (ACTIVATION.has(code) && target instanceof Element && target.closest(CONTROL)) return;
      event.preventDefault(); // no page scroll
      // only the move keys repeat while held, and not those the game takes once
      const { mode, game } = current.current;
      const once = mode === 'play' && games[game]?.once?.includes(button);
      if (!event.repeat || (MOVES.test(code) && !once)) onKey(button);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [games, onKey]);

  useEffect(() => {
    const stop = () => update(pause);
    const onVisibility = () => document.hidden && stop();
    const events = ['blur', 'resize', 'orientationchange'] as const;
    events.forEach((name) => window.addEventListener(name, stop));
    document.addEventListener('visibilitychange', onVisibility);
    // A dialog or menu appearing, or the menu button toggling (which also resizes on desktop)
    const observer = new MutationObserver((changes) => {
      if (current.current.mode !== 'play') return;
      if (changes.some((c) => c.attributeName === 'aria-expanded') || overlayOpen()) stop();
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['aria-expanded', 'open', 'role', 'data-overlay'],
    });
    return () => {
      events.forEach((name) => window.removeEventListener(name, stop));
      document.removeEventListener('visibilitychange', onVisibility);
      observer.disconnect();
    };
  }, [update]);

  return { engine, onKey };
}
