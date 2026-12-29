import { Component, createRef, type ReactNode } from 'react';
import { quietFlow } from '@/lib/flow';
import { TURN_MS } from '@/lib/morph';
import { canMorph, deaden, playMorph, takeShot, type Morph, type Shot } from '@/lib/morphDom';

/** What is shown: a day, a month, a room's number. With several, the first that differs decides. */
type Place = string | number | (string | number)[];

/** 1: `to` comes later than `from`; -1: earlier; 0: the same. */
function direction(from: Place, to: Place): -1 | 0 | 1 {
  const old = [from].flat();
  for (const [i, value] of [to].flat().entries()) {
    if (value !== old[i]) return old[i] === undefined || value > old[i] ? 1 : -1;
  }
  return 0;
}

interface PageTurnProps {
  at: Place;
  className?: string;
  children: ReactNode;
}

/**
 * Turns its content like a page when `at` changes (#158): a later day comes from the right while the old
 * one leaves on the left, each inside its card (`lib/morphDom.ts`). Around cards or inside one; mark what
 * doesn't depend on `at` with `data-turn="still"`. The content is React's own, updated in place, and
 * usable from the first moment. A class for the same reason as `PageMorph`.
 */
export class PageTurn extends Component<PageTurnProps> {
  private root = createRef<HTMLDivElement>();
  private morph?: Morph;

  private options(prev: PageTurnProps) {
    const root = this.root.current;
    const scroller = root?.closest('dialog') ? null : root?.closest('main');
    const stage = scroller?.parentElement;
    const turn = direction(prev.at, this.props.at);
    return root && scroller && stage && turn ? { root, scroller, stage, turn } : undefined;
  }

  override getSnapshotBeforeUpdate(prev: PageTurnProps): Shot | null {
    if (!direction(prev.at, this.props.at)) return null;
    quietFlow(this.root.current);
    const options = this.options(prev);
    const shot = options && canMorph() ? takeShot(options, this.morph) : null;
    this.morph?.finish();
    this.morph = undefined;
    return shot;
  }

  override componentDidUpdate(prev: PageTurnProps, _state: unknown, shot: Shot | null) {
    const options = shot && this.options(prev);
    if (options) this.morph = playMorph(shot, options, { full: window.innerWidth >= 768 }); // `md`
  }

  override componentWillUnmount() {
    this.morph?.finish();
  }

  override render() {
    const { className, children } = this.props;
    return (
      <div ref={this.root} className={className}>
        {children}
      </div>
    );
  }
}

/** A line of text that turns the same way: the date beside its arrows, a photo's caption. */
export class TurnText extends Component<{ at: Place; children: ReactNode }> {
  private root = createRef<HTMLSpanElement>();
  private running: Animation[] = [];
  private copy?: HTMLElement;

  override getSnapshotBeforeUpdate(prev: { at: Place }): HTMLElement | null {
    if (!direction(prev.at, this.props.at) || !canMorph()) return null;
    return this.root.current!.firstElementChild!.cloneNode(true) as HTMLElement;
  }

  override componentDidUpdate(prev: { at: Place }, _state: unknown, old: HTMLElement | null) {
    if (!old) return;
    this.end();
    const root = this.root.current!;
    const turn = direction(prev.at, this.props.at);
    deaden(old);
    old.dataset.flowGone = ''; // not a change for `lib/flow.ts`
    old.classList.add('absolute', 'inset-x-0', 'top-0');
    /** One width and a gap to that side. */
    const beside = (side: number) => `calc(${side * 100}% + ${side}rem) 0px`;
    const slide = (el: Element, from: string, to: string) =>
      el.animate(
        { translate: [from, to] },
        { duration: TURN_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
      );
    this.running = [
      slide(root.firstElementChild!, beside(turn), '0px 0px'),
      slide(old, '0px 0px', beside(-turn)),
    ];
    this.running[1]!.onfinish = this.end;
    root.dataset.turnClip = '';
    root.append(old);
    this.copy = old;
  }

  private end = () => {
    this.running.forEach((a) => a.cancel());
    this.running = [];
    this.copy?.remove();
    this.copy = undefined;
    delete this.root.current?.dataset.turnClip;
  };

  override componentWillUnmount() {
    this.end();
  }

  override render() {
    return (
      <span ref={this.root} className="relative block">
        <span className="block">{this.props.children}</span>
      </span>
    );
  }
}
