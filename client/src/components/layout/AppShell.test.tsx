import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollTo ??= () => {};
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function start() {
  window.history.replaceState(null, '', '/stock');
  mockApp('admin', stockFixture());
  const { default: App } = await import('@/App');
  render(<App />);
  await screen.findByRole('button', { name: 'Close menu' });
}
const teamLink = () => screen.queryByRole('link', { name: 'Team' });

describe('AppShell desktop sidebar', () => {
  it('the hamburger hides the sidebar and shows it again', async () => {
    await start(); // starts open
    expect(teamLink()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(teamLink()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(teamLink()).not.toBeNull();
  });

  it('a NAV link click keeps the sidebar open', async () => {
    await start();
    fireEvent.click(teamLink()!);
    await waitFor(() => expect(window.location.pathname).toBe('/team'));
    expect(teamLink()).not.toBeNull();
  });

  it('the brand link stays in the header when the sidebar is hidden', async () => {
    await start();
    const brand = () => screen.getByRole('link', { name: 'Fomka' });
    const before = brand();
    const menu = screen.getByRole('button', { name: 'Close menu' });
    expect(menu.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(menu);
    expect(screen.getAllByRole('link', { name: 'Fomka' })).toHaveLength(1);
    expect(brand()).toBe(before);
  });
});

describe('AppShell content width', () => {
  const box = () => screen.getByRole('main').firstElementChild as HTMLElement;
  it('the Team plan page is not capped at max-w-7xl; Stock is', async () => {
    await start();
    expect(box().className).toContain('max-w-7xl');
    fireEvent.click(teamLink()!);
    await waitFor(() => expect(window.location.pathname).toBe('/team'));
    await waitFor(() => expect(box().className).not.toContain('max-w-7xl'));
    fireEvent.click(await screen.findByRole('tab', { name: /schedule/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/team/schedule'));
    await waitFor(() => expect(box().className).toContain('max-w-7xl'));
  });
});
