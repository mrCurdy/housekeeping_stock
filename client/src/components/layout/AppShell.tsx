import type { Permission } from '@app/shared';
import {
  BookOpen,
  Boxes,
  Broom,
  ClipboardList,
  DoorOpen,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  Package,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { Button, EmptyState } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import type { Messages } from '@/i18n/en';
import { cn } from '@/lib/cn';
import { TopicSheetHost } from '@/pages/guides/TopicSheetHost';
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
  const page = NAV.find((n) => pathname === n.to || pathname.startsWith(`${n.to}/`));
  const blocked = ready && !!page && !allowed(page);
  const home = homePath(allowed);
  if (blocked && home) return <Navigate to={home} replace />;

  const sidebar = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.filter(allowed).map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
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
      ))}
    </nav>
  );

  return (
    <div className="relative flex h-full flex-col overflow-clip">
      <header className="relative flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-4 aurora:border-transparent aurora:bg-transparent">
        <Button
          variant="ghost"
          size="icon"
          aria-label={menuShown ? t.nav.closeMenu : t.nav.openMenu}
          aria-expanded={menuShown}
          onClick={() => (desktop ? toggleSidebar() : setMobileOpen(!mobileOpen))}
        >
          <Menu className="h-5 w-5" />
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
        {/* Desktop sidebar */}
        {sidebarOpen && (
          <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-surface md:flex aurora:max-h-full aurora:self-start aurora:overflow-y-auto aurora:rounded-r-lg aurora:border-r-0 aurora:scrollbar-thin">
            {sidebar}
          </aside>
        )}

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div
              className="absolute inset-0 animate-fade-in bg-scrim"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="absolute inset-y-0 left-0 w-64 animate-slide-up border-r border-border bg-surface">
              <div className="flex items-center justify-end p-2 pb-0">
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
          <main className="flex-1 overflow-y-auto scrollbar-thin">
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

function Brand({ home = '/' }: { home?: string }) {
  const { t } = useI18n();
  return (
    <NavLink to={home} className="focus-ring flex items-center gap-2 rounded-md font-semibold">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-fg">
        <Boxes className="h-4 w-4" />
      </span>
      {t.appName}
    </NavLink>
  );
}
