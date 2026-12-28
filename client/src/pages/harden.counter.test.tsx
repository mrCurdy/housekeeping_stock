import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today } from '@/test/fixtures';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  window.history.replaceState(null, '', '/counter/l1');
  // jsdom has no canvas: the fireworks only mount their (blank) overlay
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('count room list', () => {
  it.fails('#186: Enter on the last empty row sets off no fireworks', async () => {
    const day = { l1: { towels: 3 } };
    mockApp(
      'housekeeper',
      stockFixture({ locations: [{ id: 'l1', name: 'Store' }], counts: { [today]: day } }),
      // the server answers a count with every count of that day
      (method) => (method === 'PUT' ? { status: 200, body: day } : undefined),
    );
    const { default: App } = await import('../App');
    const { container } = render(<App />);
    await userEvent.setup().type(await screen.findByLabelText('Sheets'), '{Enter}');
    await vi.waitFor(() => expect(screen.getByText('1 of 2 counted')).toBeInTheDocument());
    expect(container.querySelector('.salute')).toBeNull();
  });
});
