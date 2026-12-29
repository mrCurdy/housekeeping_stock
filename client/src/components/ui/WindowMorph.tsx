import { Component, type ReactNode, type RefObject } from 'react';
import { WINDOW_MORPH_MS } from '@/lib/morph';
import { windowCloses, windowOpened, type MorphWindow } from '@/lib/windowMorph';

interface Props {
  /** It closes when this turns false, or when it is unmounted. */
  open: boolean;
  /** The window itself: its box, background and content. Can hold children, so not an `<img>`. */
  target: RefObject<HTMLElement | null>;
  /** What it grows out of, if that isn't what was pressed last. */
  door?: RefObject<HTMLElement | null>;
  /** A toast: out of the screen's edge. */
  edge?: boolean;
  ms?: number;
  /** The window's background class. */
  fill?: string;
  children: ReactNode;
}

/**
 * Around anything that opens over the page: it grows out of its trigger and returns into it
 * (`lib/windowMorph.ts`, #157). Adds no element. A class, because only `getSnapshotBeforeUpdate` and
 * `componentWillUnmount` see the window with its content right before React removes it.
 */
export class WindowMorph extends Component<Props> {
  private win: MorphWindow = {
    el: () => this.props.target.current,
    ownDoor: () => this.props.door?.current ?? null,
    ms: this.props.ms ?? WINDOW_MORPH_MS,
    fill: this.props.fill ?? 'bg-surface',
    edge: !!this.props.edge,
  };

  override componentDidMount() {
    if (this.props.open) windowOpened(this.win);
  }

  override getSnapshotBeforeUpdate(prev: Props) {
    if (prev.open && !this.props.open) windowCloses(this.win);
    return null;
  }

  override componentDidUpdate(prev: Props) {
    if (!prev.open && this.props.open) windowOpened(this.win);
  }

  override componentWillUnmount() {
    if (this.props.open) windowCloses(this.win);
  }

  override render() {
    return this.props.children;
  }
}
