/**
 * Dialogs, menus, sheets, toasts and the cat grow out of what was pressed and return into it (#157), with
 * the moves of `cardMorph.ts`. `WindowMorph` (`components/ui/`) reports what opens and closes; everything
 * of one commit is played together right after it, before the browser paints: by then a dialog is open
 * and on top, and a window that gives way to another one (a menu item that opens a dialog) flows into it.
 */
import {
  closeCard,
  doorLook,
  openCard,
  settleCard,
  takeCard,
  type CardShot,
  type Look,
  type Running,
} from './cardMorph';
import { quietFlow } from './flow';
import type { Box } from './morph';
import { canMorph } from './morphDom';

export interface MorphWindow {
  el: () => HTMLElement | null;
  ms: number;
  fill: string;
  /** It comes out of the screen's right edge instead of what was pressed. */
  edge: boolean;
  /** What it returns into: set when it opens. */
  door?: HTMLElement;
  /** A fixed trigger. */
  ownDoor?: () => HTMLElement | null;
}

interface Closing {
  win: MorphWindow;
  el: HTMLElement;
  shot: CardShot;
  /** `RoomMorph` moves this dialog; only a change to another dialog is ours. */
  room: boolean;
}

// ---- what was pressed last ----

const CONTROL =
  'button, a, label, summary, input, select, textarea, [role="button"], li, tr, [data-morph="card"]';
/** Longer ago, and the window opened by itself (Back, a link in the address). */
const PRESS_MS = 5000;
let pressed: { el: HTMLElement; at: number } | undefined;

const onPress = ({ target }: Event) => {
  const el = target instanceof Element ? target.closest<HTMLElement>(CONTROL) : null;
  pressed = el ? { el, at: performance.now() } : undefined;
};
// Enter and Space on a button make a click too; a drag has only the first of the two
for (const type of ['pointerdown', 'click']) document.addEventListener(type, onPress, true);

// ---- the changes of one commit ----

const opening = new Set<MorphWindow>();
let closing: Closing[] = [];
let waiting = false;
/** Windows on their way back, by what they return into. */
const returning = new WeakMap<HTMLElement, Running>();

function schedule() {
  if (waiting) return;
  waiting = true;
  queueMicrotask(flush);
}

const isRoomDialog = (el: HTMLElement) =>
  el instanceof HTMLDialogElement && !!el.closest('[data-room-dialog]');

/** The window is in the document (a dialog may still have to open in the same commit). */
export function windowOpened(win: MorphWindow) {
  quietFlow(win.el());
  opening.add(win);
  schedule();
}

/** Call while the window is still there with its content, whatever closes it. */
export function windowCloses(win: MorphWindow) {
  if (opening.delete(win)) return;
  const el = win.el();
  if (!el || !canMorph()) return;
  // A window inside one that goes as a whole
  if (closing.some((c) => c.el !== el && c.el.contains(el))) return;
  quietFlow(el);
  const shot = takeCard(el);
  settleCard(el);
  // Whatever its own button opens next belongs to the trigger that is still there
  if (pressed && el.contains(pressed.el)) {
    pressed = win.door && { el: win.door, at: pressed.at };
  }
  if (!shot) return;
  closing.push({ win, el, shot, room: isRoomDialog(el) });
  schedule();
}

const edgeLook = ({ y, h }: Box): Look => ({
  box: { x: window.innerWidth + 8, y: y + h / 2 - 20, w: 40, h: 40 },
  radius: 20,
});

function flush() {
  waiting = false;
  const opened = [...opening];
  // Not really gone: StrictMode takes effects down and puts them back
  const closed = closing.filter(({ el }) => !opened.some((win) => win.el() === el));
  opening.clear();
  closing = [];
  if (!canMorph()) return;
  const full = window.innerWidth >= 768; // Tailwind `md`

  for (const win of opened) {
    const el = win.el();
    if (!el?.isConnected) continue;
    const i = win.edge ? -1 : closed.findIndex((c) => !c.win.edge);
    if (isRoomDialog(el) && i < 0) continue;
    const old = i < 0 ? undefined : closed.splice(i, 1)[0];
    let start: Look | undefined;
    if (win.edge) {
      const { top: y, height: h } = el.getBoundingClientRect();
      start = edgeLook({ x: 0, y, w: 0, h });
    } else {
      const recent = pressed && performance.now() - pressed.at < PRESS_MS ? pressed.el : undefined;
      win.door = win.ownDoor?.() ?? old?.win.door ?? recent;
      // Opened again while it was still returning: from where it is now
      const last = win.door && returning.get(win.door);
      const back = last?.done() ? undefined : last;
      start = old ? undefined : (back?.look() ?? doorLook(win.door));
      back?.finish();
    }
    openCard(el, { from: old?.shot, door: start, full, pace: win });
  }

  for (const { win, shot, room } of closed) {
    if (room) continue;
    const { door } = win;
    // Over the page, or over the dialog that is still open
    const below = win.edge ? undefined : [...document.querySelectorAll('dialog[open]')].at(-1);
    const move = closeCard(shot, {
      back: win.edge ? edgeLook(shot.box) : doorLook(door),
      full,
      pace: win,
      host: below instanceof HTMLElement ? below : undefined,
    });
    if (door) returning.set(door, move);
  }
}
