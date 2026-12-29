import type { Permission } from '@app/shared';
import {
  BookOpen,
  Broom,
  ClipboardList,
  DoorOpen,
  Gamepad2,
  ListChecks,
  Lock,
  LogOut,
  Package,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type WheelEvent,
} from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { Alert, Button, EmptyState, Spinner } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import type { Messages } from '@/i18n/en';
import { cn } from '@/lib/cn';
import { MENU_MORPH_MS } from '@/lib/morph';
import { TopicSheetHost } from '@/pages/guides/TopicSheetHost';
import { BoxIcon } from './BoxIcon';
import { CatButton } from './CatButton';
import { Menu } from './Menu';
import { PageMorph } from './PageMorph';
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
  /** Never the home page: `homePath` skips it. */
  notHome?: boolean;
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
  { to: '/game', label: (t) => t.nav.game, icon: Gamepad2, notHome: true },
];

/** The path as the router matches routes: ignoring letter case and percent-encoding. */
function matchPath(pathname: string) {
  try {
    return decodeURIComponent(pathname).toLowerCase();
  } catch {
    return pathname.toLowerCase(); // a malformed %-sequence stays as it is
  }
}

type Allowed = (n: NavItem) => boolean;

/** Whether this session may open a NAV entry: its `perm` and, for `needsMember`, a member session. */
function useAllowed(): Allowed {
  const { can, member } = useAuth();
  return (n) => (!n.perm || can(n.perm)) && (!n.needsMember || !!member);
}

/**
 * The page a session starts on: the first NAV entry it may land on (member /my-day, admin /stock,
 * housekeeper /counter, reception /checklist). `notHome` entries don't count: undefined when the
 * admin has left the role no page.
 */
const homePath = (allowed: Allowed) => NAV.find((n) => !n.notHome && allowed(n))?.to;

/** Shown instead of a page when the role may open none. */
function NoPages() {
  const { t } = useI18n();
  return <EmptyState icon={<Lock />} title={t.nav.noPages} description={t.common.askAdmin} />;
}

/** The index route: sends `/` to the role's home page. */
export function HomeRedirect() {
  const { ready } = useAuth();
  const allowed = useAllowed();
  const { t } = useI18n();
  const { loadError, reload } = useStock();
  // The role permissions come with the data: until then the home page isn't known
  if (!ready) {
    return loadError ? (
      <Alert tone="danger" title={t.common.loadFailed}>
        {loadError}{' '}
        <Button variant="link" onClick={() => void reload()}>
          {t.common.tryAgain}
        </Button>
      </Alert>
    ) : (
      <Spinner />
    );
  }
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
  const path = matchPath(pathname);
  const pageIndex = NAV.findIndex((n) => path === n.to || path.startsWith(`${n.to}/`));
  const page = NAV[pageIndex];
  const mainRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const blocked = ready && !!page && !allowed(page);
  const home = homePath(allowed);
  if (blocked && home) return <Navigate to={home} replace />;

  const sidebar = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.filter(allowed).map(({ to, label, icon: Icon }) => (
        <div key={to}>
          <NavLink
            to={to}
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
      <header className="relative flex h-14 shrink-0 items-center gap-2 border-b border-transparent bg-transparent px-4 max-md:gap-0 max-md:px-2">
        <Button
          ref={menuButton}
          variant="ghost"
          size="icon"
          aria-label={menuShown ? t.nav.closeMenu : t.nav.openMenu}
          aria-expanded={menuShown}
          onClick={() => (desktop ? toggleSidebar() : setMobileOpen(!mobileOpen))}
        >
          <LogoBadge open={menuShown} />
        </Button>
        {/* On a phone the page's title takes the place of the app name */}
        <div className="min-w-0 flex-1 max-md:mx-1">
          <div className="group/title flex w-fit max-w-full items-center">
            {!desktop && <div ref={setTitleSlot} className="min-w-0" />}
            <span className="font-semibold group-has-[h1]/title:hidden">{t.appName}</span>
          </div>
        </div>
        {desktop && (
          <div
            ref={setTitleSlot}
            className="pointer-events-none absolute inset-y-0 left-1/2 flex w-[40%] -translate-x-1/2 items-center justify-center"
          />
        )}
        <CatButton />
        <LanguageSwitcher />
        <PaletteToggle />
        <ThemeToggle />
        <Button
          variant="ghost"
          size="icon"
          className="max-md:w-8"
          title={t.nav.logout}
          aria-label={t.nav.logout}
          onClick={logout}
        >
          <LogOut className="h-5 w-5" />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <Menu
          key={desktop ? 'desktop' : 'phone'}
          open={menuShown}
          desktop={desktop}
          door={menuButton}
          onClose={() => setMobileOpen(false)}
        >
          {sidebar}
        </Menu>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Once scrolled, content dissolves under the header (`fade-top`, set without a re-render) */}
          <main
            ref={mainRef}
            className="flex-1 overflow-y-auto scrollbar-thin fade-top"
            onScroll={(e) =>
              e.currentTarget.toggleAttribute('data-scrolled', e.currentTarget.scrollTop > 0)
            }
          >
            <PageMorph
              page={pageIndex}
              scroller={mainRef}
              title={titleSlot}
              className={cn(
                'mx-auto w-full px-4 py-6 sm:px-6 lg:px-8',
                // The Plan board (/team) uses the whole window; other pages stay 1280 px
                path !== '/team' && 'max-w-7xl',
              )}
            >
              <PageTitleContext.Provider value={titleSlot}>
                {blocked ? <NoPages /> : <Outlet />}
                <TopicSheetHost />
              </PageTitleContext.Provider>
            </PageMorph>
          </main>
        </div>
      </div>
    </div>
  );
}

/** The round badge with the box; its lid opens and shuts in time with the menu (`MENU_MORPH_MS`). */
function LogoBadge({ open }: { open: boolean }) {
  return (
    <span
      className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-fg"
      style={{ '--menu-ms': `${MENU_MORPH_MS}ms` } as CSSProperties}
    >
      <BoxIcon open={open} className={cn('duration-(--menu-ms)', open ? 'ease-menu' : 'ease-in')} />
    </span>
  );
}
