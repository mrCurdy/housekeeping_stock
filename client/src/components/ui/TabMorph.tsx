import { Component, type ReactNode, type RefObject } from 'react';
import { finishCardMorph } from '@/lib/cardMorph';
import { quietFlow } from '@/lib/flow';
import { canMorph, playMorph, takeShot, type Morph, type Shot } from '@/lib/morphDom';

interface Props {
  /** The open tab. */
  value: string;
  /** Every tab's panel; only the open one has content. */
  panels: RefObject<Map<string, HTMLElement>>;
  children: ReactNode;
}

/**
 * Around the panels of `Tabs`: another tab's containers grow out of the old tab's, like the pages of
 * the menu (`PageMorph`, #156), but the page keeps its scroll. Outside `main` (a dialog) nothing moves.
 */
export class TabMorph extends Component<Props> {
  private morph?: Morph;

  private options(tab: string) {
    const root = this.props.panels.current.get(tab);
    const scroller = root?.closest('dialog') ? null : root?.closest('main');
    const stage = scroller?.parentElement;
    return root && scroller && stage ? { root, scroller, stage } : undefined;
  }

  override getSnapshotBeforeUpdate(prev: Props): Shot | null {
    if (prev.value === this.props.value) return null;
    finishCardMorph();
    for (const tab of [prev.value, this.props.value]) {
      quietFlow(this.props.panels.current.get(tab));
    }
    const options = this.options(prev.value);
    const shot = options && canMorph() ? takeShot(options, this.morph) : null;
    this.morph?.finish();
    this.morph = undefined;
    return shot;
  }

  override componentDidUpdate(prev: Props, _state: unknown, shot: Shot | null) {
    if (prev.value === this.props.value || !shot) return;
    const options = this.options(this.props.value);
    if (options) this.morph = playMorph(shot, options, { full: window.innerWidth >= 768 }); // `md`
  }

  override componentWillUnmount() {
    this.morph?.finish();
  }

  override render() {
    return this.props.children;
  }
}
