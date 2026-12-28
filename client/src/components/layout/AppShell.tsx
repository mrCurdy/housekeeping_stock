import type { Permission } from '@app/shared';
import {
  BookOpen,
  Broom,
  ClipboardList,
  DoorOpen,
  ListChecks,
  Lock,
  LogOut,
  Package,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type WheelEvent,
} from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import type { Messages } from '@/i18n/en';
import { cn } from '@/lib/cn';
import { prefersReducedMotion } from '@/lib/motion';
import { TopicSheetHost } from '@/pages/guides/TopicSheetHost';
import { BoxesLogo } from './BoxesLogo';
import { PageTitleContext } from './PageTitleContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PaletteToggle } from './PaletteToggle';
import { ThemeToggle } from './ThemeToggle';

interface NavItem {
  to: string;
  label: (t: Messages) => string;
  icon: ComponentType<{ className?: string }>;
  /** Shown only to roles with this permission; the others are redirected to their home page. */
  perm?: Permission;
  /** Shown only to a member session (personal PIN); the others are redirected like `perm`. */
  needsMember?: boolean;
}

/** Add pages to the sidebar here (and their route in App.tsx). */
const NAV: NavItem[] = [
  { to: '/my-day', label: (t) => t.nav.myDay, icon: Sun, needsMember: true },
  { to: '/stock', label: (t) => t.nav.stock, icon: Package, perm: 'daily' },
  { to: '/counter', label: (t) => t.nav.counter, icon: ClipboardList, perm: 'count' },
  { to: '/checklist', label: (t) => t.nav.checklist, icon: ListChecks, perm: 'checklist' },
  { to: '/guides', label: (t) => t.nav.guides, icon: BookOpen, perm: 'guides' },
  { to: '/rooms', label: (t) => t.nav.rooms, icon: DoorOpen, perm: 'setup' },
  { to: '/cleaning', label: (t) => t.nav.cleaning, icon: Broom, perm: 'cleaning' },
  { to: '/team', label: (t) => t.nav.team, icon: Users, perm: 'team' },
  { to: '/settings', label: (t) => t.nav.settings, icon: Settings, perm: 'pins' },
];

type Allowed = (n: NavItem) => boolean;

/** Whether this session may open a NAV entry: its `perm` and, for `needsMember`, a member session. */
function useAllowed(): Allowed {
  const { can, member } = useAuth();
  return (n) => (!n.perm || can(n.perm)) && (!n.needsMember || !!member);
}

/**
 * The page a session starts on: the first NAV entry it may land on (member /my-day, admin /stock,
 * housekeeper /counter, reception /checklist). Undefined when the admin has left the role no page.
 */
const homePath = (allowed: Allowed) => NAV.find(allowed)?.to;

/** Shown instead of a page when the role may open none. */
function NoPages() {
  const { t } = useI18n();
  return <EmptyState icon={<Lock />} title={t.nav.noPages} description={t.common.askAdmin} />;
}

/** The index route: sends `/` to the role's home page. */
export function HomeRedirect() {
  const { ready } = useAuth();
  const allowed = useAllowed();
  // The role permissions come with the data: until then the home page isn't known
  if (!ready) return null;
  const home = homePath(allowed);
  return home ? <Navigate to={home} replace /> : <NoPages />;
}

const SIDEBAR_KEY = 'fomka.sidebar';
const isDesktop = () => window.innerWidth >= 768; // Tailwind `md`

/** Desktop sidebar open/hidden (remembered); starts open. */
function useSidebar() {
  const [open, setOpen] = useState(() => localStorage.getItem(SIDEBAR_KEY) !== 'closed');
  const toggle = () => {
    localStorage.setItem(SIDEBAR_KEY, open ? 'closed' : 'open');
    setOpen(!open);
  };
  return [open, toggle] as const;
}

/**
 * The menu stays mounted and slides with CSS transitions, so a toggle in the middle of a move just
 * turns it around, and nothing moves on page load. `inert` + `invisible` keep a closed menu out of
 * reach; `aria-hidden` says the same to tools that don't know `inert`.
 */
const menuState = (open: boolean) => ({ inert: !open, 'aria-hidden': !open || undefined });

/** Container and scrim: in 500 ms, out 200 ms. */
const slide = (open: boolean) =>
  open
    ? 'motion-safe:duration-500 motion-safe:ease-menu'
    : 'motion-safe:duration-200 motion-safe:ease-in';

/**
 * A link: slides in one step after the one above it. On close it stays put in its container and
 * goes back to the start only when that is out of sight (after its 200 ms).
 */
const ladder = (open: boolean) =>
  cn(
    'motion-safe:transition-[translate,opacity]',
    open
      ? 'motion-safe:delay-[calc(var(--menu-step)*40ms)] motion-safe:duration-320 motion-safe:ease-menu'
      : '-translate-x-8 opacity-0 motion-safe:delay-200 motion-safe:duration-0',
  );

/**
 * Only the page's `main` scrolls: a wheel over the header or the desktop menu is passed on to it.
 * A menu with room left to scroll goes first; open dialogs and dropdowns keep the wheel.
 */
function forwardWheel(e: WheelEvent<HTMLElement>, main: HTMLElement) {
  const { target, deltaY, deltaMode, ctrlKey, shiftKey } = e;
  // Ctrl+wheel zooms, Shift+wheel goes sideways
  if (ctrlKey || shiftKey || !deltaY || !(target instanceof Element)) return;
  // A portal's events reach the shell through React, though its element is outside it
  if (!e.currentTarget.contains(target) || main.contains(target)) return;
  if (target.closest('dialog, [role="dialog"], [role="menu"]')) return;
  const menu = target.closest('aside');
  if (menu) {
    const left =
      deltaY > 0 ? menu.scrollHeight - menu.clientHeight - menu.scrollTop : menu.scrollTop;
    if (left >= 1) return;
  }
  // deltaMode: 0 pixels, 1 lines, 2 pages
  const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? main.clientHeight : 1;
  main.scrollBy({ top: deltaY * unit });
}

/**
 * Pages lie side by side in menu order. Another menu item starts at the top, and `data-page-slide`
 * on <html> tells the view transition (`styles/index.css`) which way to go. Set before the browser
 * takes the picture of the new page, so Back and Forward get the right side too.
 * Returns the ref for the page's scroll area.
 */
function usePageSlide(index: number) {
  const main = useRef<HTMLElement>(null);
  const last = useRef(index);
  useLayoutEffect(() => {
    if (last.current === index) return;
    document.documentElement.dataset.pageSlide = index > last.current ? 'next' : 'prev';
    last.current = index;
    if (!main.current) return;
    main.current.scrollTop = 0;
    main.current.removeAttribute('data-scrolled');
  }, [index]);
  return main;
}

/** Browsers without view transitions, and reduced motion, just switch the page. */
const canSlide = () => 'startViewTransition' in document && !prefersReducedMotion();

export function AppShell() {
  const { t } = useI18n();
  const { ready, logout } = useAuth();
  const allowed = useAllowed();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, toggleSidebar] = useSidebar();
  const [desktop, setDesktop] = useState(isDesktop);
  const [titleSlot, setTitleSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const onResize = () => setDesktop(isDesktop());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const menuShown = desktop ? sidebarOpen : mobileOpen;
  const { pathname } = useLocation();
  // A page this role can't use → its home page (once the role permissions have loaded)
  const pageIndex = NAV.findIndex((n) => pathname === n.to || pathname.startsWith(`${n.to}/`));
  const page = NAV[pageIndex];
  const mainRef = usePageSlide(pageIndex);
  const blocked = ready && !!page && !allowed(page);
  const home = homePath(allowed);
  if (blocked && home) return <Navigate to={home} replace />;

  const sidebar = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.filter(allowed).map(({ to, label, icon: Icon }, i) => (
        <div key={to} className={ladder(menuShown)} style={{ '--menu-step': i } as CSSProperties}>
          <NavLink
            to={to}
            viewTransition={to !== page?.to && canSlide()}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'focus-ring flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary-soft text-primary'
                  : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">{label(t)}</span>
          </NavLink>
        </div>
      ))}
    </nav>
  );

  return (
    <div
      className="relative flex h-full flex-col overflow-clip"
      onWheel={(e) => {
        // The open phone drawer doesn't scroll the page behind it
        if (mainRef.current && (desktop || !mobileOpen)) forwardWheel(e, mainRef.current);
      }}
    >
      <header className="relative flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-4 aurora:border-transparent aurora:bg-transparent">
        <Button
          variant="ghost"
          size="icon"
          aria-label={menuShown ? t.nav.closeMenu : t.nav.openMenu}
          aria-expanded={menuShown}
          onClick={() => (desktop ? toggleSidebar() : setMobileOpen(!mobileOpen))}
        >
          <LogoBadge open={menuShown} />
        </Button>
        <Brand home={home} />
        <div className="flex-1" />
        {desktop && (
          <div
            ref={setTitleSlot}
            className="pointer-events-none absolute inset-y-0 left-1/2 flex w-[40%] -translate-x-1/2 items-center justify-center"
          />
        )}
        <LanguageSwitcher />
        <PaletteToggle />
        <ThemeToggle />
        <Button
          variant="ghost"
          size="icon"
          title={t.nav.logout}
          aria-label={t.nav.logout}
          onClick={logout}
        >
          <LogOut className="h-5 w-5" />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        {/* Desktop sidebar: the negative margin slides it out and gives its width to the page */}
        {desktop && (
          <aside
            {...menuState(sidebarOpen)}
            className={cn(
              'flex w-56 shrink-0 flex-col overflow-y-auto scrollbar-thin border-r border-border bg-surface motion-safe:transition-[margin-left,visibility] aurora:max-h-full aurora:self-start aurora:rounded-r-lg aurora:border-r-0',
              slide(sidebarOpen),
              !sidebarOpen && 'invisible -ml-56',
            )}
          >
            {sidebar}
          </aside>
        )}

        {/* Mobile drawer */}
        {!desktop && (
          <div
            {...menuState(mobileOpen)}
            className={cn(
              'fixed inset-0 z-40 [view-transition-name:drawer] motion-safe:transition-[visibility]',
              slide(mobileOpen),
              !mobileOpen && 'pointer-events-none invisible',
            )}
          >
            <div
              className={cn(
                'absolute inset-0 bg-scrim motion-safe:transition-opacity',
                slide(mobileOpen),
                !mobileOpen && 'opacity-0',
              )}
              onClick={() => setMobileOpen(false)}
            />
            <aside
              className={cn(
                'absolute inset-y-0 left-0 w-64 border-r border-border bg-surface motion-safe:transition-[translate]',
                slide(mobileOpen),
                !mobileOpen && '-translate-x-full',
              )}
            >
              <div className="flex items-center justify-between p-2 pb-0">
                {/* The drawer covers the header's logo button, so it shows the mark itself */}
                <span className="px-1">
                  <LogoBadge open={mobileOpen} />
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.nav.closeMenu}
                  onClick={() => setMobileOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {sidebar}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Once scrolled, content dissolves under the header (`fade-top`, set without a re-render) */}
          <main
            ref={mainRef}
            className="flex-1 overflow-y-auto scrollbar-thin fade-top [view-transition-name:page]"
            onScroll={(e) =>
              e.currentTarget.toggleAttribute('data-scrolled', e.currentTarget.scrollTop > 0)
            }
          >
            <div
              className={cn(
                'mx-auto w-full px-4 py-6 sm:px-6 lg:px-8',
                // The Plan board (/team) uses the whole window; other pages stay 1280 px
                pathname !== '/team' && 'max-w-7xl',
              )}
            >
              <PageTitleContext.Provider value={desktop ? titleSlot : null}>
                {blocked ? <NoPages /> : <Outlet />}
                <TopicSheetHost />
              </PageTitleContext.Provider>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

/** The round badge with the boxes; they rearrange in time with the menu's slide. */
function LogoBadge({ open }: { open: boolean }) {
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-fg">
      <BoxesLogo open={open} className={slide(open)} />
    </span>
  );
}

function Brand({ home = '/' }: { home?: string }) {
  const { t } = useI18n();
  return (
    <NavLink to={home} className="focus-ring rounded-md font-semibold">
      {t.appName}
    </NavLink>
  );
}
