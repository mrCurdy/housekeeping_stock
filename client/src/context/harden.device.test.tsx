import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, AUTH_EXPIRED } from '@/lib/api';
import { mockApi } from '@/test/fetch';
import { stockFixture } from '@/test/fixtures';
import { installShims, PageProviders } from '@/test/render';
import { useAuth } from './AuthContext';
import { useConfirm } from './ConfirmContext';
import { useI18n } from './I18nContext';
import { useStock } from './StockContext';
import { useToast } from './ToastContext';

/** Hardening H11: what stays on the device after a logout or an ended session. */
const HOSTILE = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';

beforeEach(() => {
  installShims();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** `members` answer `/auth/me` in turn: one per login. */
function server(member?: { id: string; name: string; look?: object }) {
  let session: typeof member | null = member ?? null;
  let signedIn = true;
  let item = 'Secret towels';
  const fetch = mockApi((method, path) => {
    if (path === '/auth/me')
      return { status: 200, body: { role: 'admin', ...(session && { member: session }) } };
    if (path === '/auth/logout') {
      signedIn = false;
      session = null;
      return { status: 204 };
    }
    if (path === '/auth/login') {
      signedIn = true;
      item = 'Next user soap';
      return { status: 200, body: { role: 'admin' } };
    }
    if (path === '/data') {
      const items = [{ id: 'towels', name: item, multipliers: {} }];
      return { status: signedIn ? 200 : 401, body: stockFixture({ items }) };
    }
    return { status: 200, body: {} };
  });
  return fetch;
}

function Inside() {
  const { logout } = useAuth();
  const { data } = useStock();
  const { lang } = useI18n();
  const confirm = useConfirm();
  const toast = useToast();
  const [done, setDone] = useState(false);
  return (
    <div>
      <p data-testid="lang">{lang}</p>
      <ul>
        {data.items.map((i) => (
          <li key={i.id}>{i.name}</li>
        ))}
      </ul>
      <button onClick={() => void logout()}>Log out</button>
      <button
        onClick={async () => {
          if (await confirm({ title: 'Delete Anna Tamm?' })) {
            await api.delete('/team/members/m1');
            setDone(true);
          }
        }}
      >
        Ask
      </button>
      <button onClick={() => toast.error(HOSTILE, HOSTILE)}>Toast</button>
      {done && 'done'}
    </div>
  );
}

const open = () =>
  render(
    <PageProviders>
      <Inside />
    </PageProviders>,
  );

const loginAgain = async () => {
  await userEvent.type(await screen.findByLabelText('PIN'), '1234');
};

describe('H11 logout on a shared device', () => {
  it('drops the dataset: the next login never sees the old one', async () => {
    server();
    open();
    await screen.findByText('Secret towels');
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByLabelText('PIN');
    expect(document.body).not.toHaveTextContent('Secret towels');
    await loginAgain();
    await screen.findByText('Next user soap');
    expect(document.body).not.toHaveTextContent('Secret towels');
  });

  it('keeps no dataset, name or PIN in web storage', async () => {
    server({ id: 'm1', name: 'Anna Tamm' });
    open();
    await screen.findByText('Secret towels');
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await loginAgain();
    await screen.findByText('Next user soap');
    const stored = JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]);
    expect(stored).not.toMatch(/Secret towels|Anna|1234|m1/);
  });

  it("gives the device its own language back after a member's session", async () => {
    localStorage.setItem('lang', 'en');
    server({ id: 'm1', name: 'Anna', look: { lang: 'et' } });
    open();
    await waitFor(() => expect(screen.getByTestId('lang')).toHaveTextContent('et'));
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByLabelText('PIN');
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(localStorage.getItem('lang')).toBe('en');
  });

  it.fails('#217: a confirm dialog of an ended session is not left on the PIN screen', async () => {
    server();
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Ask' }));
    await screen.findByText('Delete Anna Tamm?');
    act(() => void window.dispatchEvent(new Event(AUTH_EXPIRED)));
    await screen.findByLabelText('PIN');
    await waitFor(() => expect(screen.queryByText('Delete Anna Tamm?')).not.toBeInTheDocument());
  });
});

describe('H11 user text', () => {
  it('is shown as text, not as markup', async () => {
    server();
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Toast' }));
    expect(await screen.findAllByText(HOSTILE)).toHaveLength(2);
    expect(document.querySelector('script, img[src="x"]')).toBeNull();
  });

  it('no source file writes raw HTML, apart from fixed or generated markup', () => {
    const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const raw = /dangerouslySetInnerHTML|\.(inner|outer)HTML\s*=|insertAdjacentHTML|srcDoc=|eval\(/;
    const files = Object.keys(sources).filter((f) => raw.test(sources[f]!));
    // qr.ts: the qrcode library's SVG; morphDom.ts: its own filter with a numbered id
    expect(files.sort()).toEqual(['../lib/morphDom.ts', '../lib/qr.ts']);
  });
});
