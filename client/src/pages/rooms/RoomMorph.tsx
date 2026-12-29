import { Component, createRef, type ReactNode } from 'react';
import {
  closeCard,
  doorLook,
  finishCardMorph,
  openCard,
  runningCard,
  takeCard,
  type CardShot,
  type Look,
} from '@/lib/cardMorph';
import { cn } from '@/lib/cn';
import { quietFlow } from '@/lib/flow';
import { canMorph } from '@/lib/morphDom';
import { Reflow } from '@/lib/reflow';

interface Props {
  /** The open card, by the `data-room-door` of the tile or chip it belongs to; null = none. */
  open: string | null;
  /** Finds the open card inside: a `RoomCard`, or the Cleaning page's dialog. */
  card?: '[data-room-card]' | 'dialog';
  className?: string;
  children: ReactNode;
}

interface Snapshot {
  card?: CardShot;
  door?: Look;
}

/**
 * Around the tiles (or chips) and the room card they open: the card grows out of its door, flows into
 * the next room's card and returns into its door (`lib/cardMorph.ts`, #153). A class for the same
 * reason as `PageMorph`: only it sees the old card right before React removes it, whatever closed it.
 * The tiles (or unit cards) around it travel to their new places after any change (`lib/reflow.ts`, #170).
 */
export class RoomMorph extends Component<Props> {
  private root = createRef<HTMLDivElement>();
  private reflow?: Reflow;
  private sizes?: ResizeObserver;

  private card() {
    return this.root.current?.querySelector<HTMLElement>(this.props.card ?? '[data-room-card]');
  }

  private door(key: string | null) {
    const doors = this.root.current?.querySelectorAll<HTMLElement>('[data-room-door]') ?? [];
    return doorLook([...doors].find((el) => el.dataset.roomDoor === key));
  }

  override getSnapshotBeforeUpdate(prev: Props): Snapshot | null {
    const { open } = this.props;
    if (prev.open === open) return null;
    quietFlow(this.root.current);
    const card = this.card();
    const shot = canMorph() && {
      card: card && prev.open !== null ? takeCard(card) : undefined,
      // Opened again while it was still returning: from where it is now
      door: open === null ? undefined : (runningCard(open) ?? this.door(open)),
    };
    finishCardMorph();
    return shot || null;
  }

  /** Tailwind `md`, as for the pages */
  private full = () => window.innerWidth >= 768;

  override componentDidMount() {
    const root = this.root.current!;
    this.reflow = new Reflow(root, '[data-morph="card"]:not([data-room-card])');
    this.reflow.update({ full: this.full() });
    if (typeof ResizeObserver !== 'function') return;
    // The window or the menu: before paint, so nothing is seen jumping
    this.sizes = new ResizeObserver(() => this.reflow?.update({ full: this.full() })());
    this.sizes.observe(root);
  }

  override componentDidUpdate(prev: Props, _state: unknown, shot: Snapshot | null) {
    const { open } = this.props;
    const doors = [prev.open, open];
    // The tiles are at their final places while the card measures its door, then they set off
    const travel = this.reflow?.update({
      full: this.full(),
      restart: !!shot,
      skip: (el) => prev.open !== open && doors.includes(el.dataset.roomDoor ?? ''),
    });
    if (shot) this.move(prev, shot);
    travel?.();
  }

  private move(prev: Props, shot: Snapshot) {
    const { open } = this.props;
    const full = this.full();
    const back = this.door(prev.open);
    const card = this.card();
    if (open !== null && card) openCard(card, { from: shot.card, door: shot.door, back, full });
    else if (prev.open !== null && shot.card) closeCard(shot.card, { key: prev.open, back, full });
  }

  override componentWillUnmount() {
    this.sizes?.disconnect();
    this.reflow?.stop();
    finishCardMorph();
  }

  override render() {
    const { className, children } = this.props;
    return (
      <div
        ref={this.root}
        data-flow-own=""
        data-room-dialog={this.props.card === 'dialog' ? '' : undefined}
        className={cn('relative', className)}
      >
        {children}
      </div>
    );
  }
}
