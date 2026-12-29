import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('#256: no default-PINs note', () => {
  it('the admin sees no default-PIN warning', async () => {
    window.history.replaceState(null, '', '/settings');
    const fetch = mockApp('admin', stockFixture(), (_method, url) => {
      if (url === '/auth/default-pins') return { status: 200, body: { roles: ['admin'] } };
      if (url === '/auth/qr') return { status: 200, body: { active: false } };
      return undefined;
    });
    const { default: App } = await import('../../App');
    render(<App />);
    await screen.findByText('Each role logs in with its own 4-digit PIN.', { exact: false });
    // lets a warning request answer before looking
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByText(/default PINs/i)).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).includes('default-pins'))).toBe(false);
  });
});
