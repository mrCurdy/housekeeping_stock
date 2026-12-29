import type { ComponentType } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppShell, HomeRedirect } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui';
import { AuthProvider } from '@/context/AuthContext';
import { ConfirmProvider } from '@/context/ConfirmContext';
import { DateProvider } from '@/context/DateContext';
import { GuidesProvider } from '@/context/GuidesContext';
import { I18nProvider } from '@/context/I18nContext';
import { StockProvider } from '@/context/StockContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import RouteError from '@/components/layout/RouteError';
import NotFound from '@/pages/NotFound';

/** Code-split a page: it is downloaded the first time its route is visited. */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
});

/**
 * Route table. To add a page: create it in src/pages, add a route here, and add it to NAV in AppShell.
 */
const router = createBrowserRouter([
  {
    element: <AppShell />,
    ErrorBoundary: RouteError, // a failure outside the pages
    // Shown while a lazy page loads on a hard refresh / direct link.
    HydrateFallback: () => (
      <div className="flex h-full items-center justify-center text-fg-muted">
        <Spinner />
      </div>
    ),
    children: [
      {
        // Page errors show inside the layout, so the nav stays.
        ErrorBoundary: RouteError,
        children: [
          { index: true, element: <HomeRedirect /> }, // the role's home page
          { path: 'my-day', lazy: page(() => import('@/pages/MyDay')) }, // member sessions only
          { path: 'stock', lazy: page(() => import('@/pages/Stock')) },
          // /counter = all rooms; /counter/<roomId> = one room's counting list (bookmark it per floor)
          { path: 'counter/:locationId?', lazy: page(() => import('@/pages/Counter')) },
          { path: 'checklist', lazy: page(() => import('@/pages/Checklist')) },
          // /rooms = Status, /rooms/inspection (admin only)
          { path: 'rooms/:tab?', lazy: page(() => import('@/pages/Rooms')) },
          { path: 'guides/:guideId?', lazy: page(() => import('@/pages/Guides')) },
          { path: 'cleaning', lazy: page(() => import('@/pages/Cleaning')) },
          // /team = Plan, /team/schedule, /team/profiles (admin only)
          { path: 'team/:tab?', lazy: page(() => import('@/pages/Team')) },
          { path: 'settings', lazy: page(() => import('@/pages/Settings')) }, // admin only
          { path: 'game', lazy: page(() => import('@/pages/Game')) }, // every role
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <DateProvider>
                <StockProvider>
                  <GuidesProvider>
                    <RouterProvider router={router} />
                  </GuidesProvider>
                </StockProvider>
              </DateProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
