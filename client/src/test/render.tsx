import { render, type RenderOptions, type RenderResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { AuthProvider } from '@/context/AuthContext';
import { ConfirmProvider } from '@/context/ConfirmContext';
import { DateProvider } from '@/context/DateContext';
import { GuidesProvider } from '@/context/GuidesContext';
import { I18nProvider } from '@/context/I18nContext';
import { StockProvider } from '@/context/StockContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';

/**
 * Installs what jsdom lacks for page tests: `matchMedia`, `<dialog>` `showModal`/`close` and
 * `Element.scrollTo`. Idempotent: call it in `beforeEach` for whole-app tests (`renderPage` calls
 * it for page tests).
 */
export function installShims() {
  if (typeof window.matchMedia !== 'function') {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
  }
  if (typeof HTMLDialogElement !== 'undefined') {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
  }
  Element.prototype.scrollTo ??= () => {};
}

/** The provider stack of `App.tsx` (without the router), for page tests. */
export function PageProviders({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <DateProvider>
                <StockProvider>
                  <GuidesProvider>{children}</GuidesProvider>
                </StockProvider>
              </DateProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}

/**
 * Renders `ui` inside `PageProviders`, installing the jsdom shims first. Answer `/auth/me` and
 * `/data` with `mockPageApi` from `@/test/fixtures`.
 */
export function renderPage(ui: ReactNode, options?: RenderOptions): RenderResult {
  installShims();
  return render(<PageProviders>{ui}</PageProviders>, options);
}
