import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

beforeEach(() => {
  installShims();
  window.history.replaceState(null, '', '/settings');
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('room setup add fields', () => {
  it.fails('#194: every "add" field stops at the server limit', async () => {
    mockApp(
      'admin',
      stockFixture({
        roomUnits: [{ id: 'bed', name: 'Bed', group: 'units' }],
        roomUnitGroups: [{ id: 'units', name: '' }],
      }),
    );
    const { default: App } = await import('../../App');
    render(<App />);
    await screen.findAllByRole('textbox', { name: /unit|group|status|type/i });
    const fields = screen
      .getAllByRole('textbox')
      .filter((f) =>
        /^New (unit|group|status|room type|type)/i.test(f.getAttribute('aria-label') ?? ''),
      );
    expect(fields).toHaveLength(4);
    for (const field of fields) expect(field).toHaveAttribute('maxlength', '100');
  });
});
