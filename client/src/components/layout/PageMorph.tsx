import { Component, createRef, type ReactNode, type RefObject } from 'react';
import { finishCardMorph } from '@/lib/cardMorph';
import { cn } from '@/lib/cn';
import { Flow, quietFlow } from '@/lib/flow';
import { canMorph, playMorph, takeShot, type Morph, type Shot } from '@/lib/morphDom';

interface Props {
  /** The page's place in `NAV`; another one starts a move. -1 = no menu page (`/`, not found). */
  page: number;
  /** The scroll area this sits in. */
  scroller: RefObject<HTMLElement | null>;
  /** The slot of the page title in the header. */
  title: HTMLElement | null;
  className?: string;
  children: ReactNode;
}

/**
 * The page's wrapper. Another menu item starts at the top, and its containers grow out of the old
 * ones (`lib/morphDom.ts`). A class, because only `getSnapshotBeforeUpdate` sees the old page right
 * before React replaces it: a lazy page is loaded by then, and Back and links work like the menu.
 * Changes inside a page are animated by its `Flow` (`lib/flow.ts`, #156).
 */
export class PageMorph extends Component<Props> {
  private root = createRef<HTMLDivElement>();
  private morph?: Morph;
  private flow?: Flow;

  override componentDidMount() {
    this.flow = new Flow(this.root.current!, () => window.innerWidth >= 768); // Tailwind `md`
  }

  private options() {
    const root = this.root.current;
    const scroller = this.props.scroller.current;
    const stage = scroller?.parentElement;
    return root && scroller && stage && { root, scroller, stage, title: this.props.title };
  }

  override getSnapshotBeforeUpdate(prev: Props): Shot | null {
    if (prev.page === this.props.page) return null;
    quietFlow(this.root.current);
    finishCardMorph(); // a room card mid-way is not a container of this page
    const options = this.options();
    const wanted = prev.page >= 0 && this.props.page >= 0 && canMorph();
    const shot = options && wanted ? takeShot(options, this.morph) : null;
    this.morph?.finish();
    this.morph = undefined;
    return shot;
  }

  override componentDidUpdate(prev: Props, _state: unknown, shot: Shot | null) {
    if (prev.page === this.props.page) return;
    const options = this.options();
    if (!options) return;
    options.scroller.scrollTop = 0;
    options.scroller.removeAttribute('data-scrolled');
    if (!shot) return;
    this.morph = playMorph(shot, options, { full: window.innerWidth >= 768 }); // Tailwind `md`
  }

  override componentWillUnmount() {
    this.flow?.destroy();
    this.morph?.finish();
  }

  override render() {
    const { className, children } = this.props;
    return (
      <div ref={this.root} className={cn('relative', className)}>
        {children}
      </div>
    );
  }
}
