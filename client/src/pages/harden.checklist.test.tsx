import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '@/test/fetch';
import { today } from '@/test/fixtures';

// Beds was worded "Old beds" until today
const tasks = [
  {
    id: 'a',
    name: 'Beds',
    description: 'New way',
    earlier: [{ name: 'Old beds', description: 'Old way', until: today }],
  },
];

const start = () =>
  mockApi((_method, path) => {
    if (path === '/auth/me') return { status: 200, body: { role: 'admin' } };
    if (path === '/data') {
      return {
        status: 200,
        body: {
          ...{ items: [], records: {}, groups: [], groupRecords: {}, locations: [], counts: {} },
          ...{ tasks, checks: {}, notes: {}, stockCards: [], settings: {} },
        },
      };
    }
    return { status: 200, body: {} };
  });

const open = async () => {
  const { default: App } = await import('../App');
  render(<App />);
  await screen.findByRole('checkbox', { name: 'Beds' });
  return userEvent.setup();
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  window.history.replaceState(null, '', '/checklist');
});
afterEach(() => vi.unstubAllGlobals());

describe('H14 checklist page', () => {
  it('#192: an editor left open over a day change does not save the old wording', async () => {
    const fetch = start();
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Previous day' }));
    await user.click(screen.getByRole('button', { name: 'Edit Old beds' }));
    await user.click(screen.getByRole('button', { name: 'Today' }));
    // The user typed nothing: whether the editor closed or not, Save must not rewrite today
    const save = screen.queryByRole('button', { name: 'Save' });
    if (save) await user.click(save);

    expect(fetch).not.toHaveBeenCalledWith('/api/tasks/a', expect.anything());
  });

  it('#193: the text fields stop at the server limits', async () => {
    start();
    const user = await open();
    const note = screen.getByRole('textbox', { name: 'Notes for the next shift' });
    expect(note).toHaveAttribute('maxlength', '5000');
    await user.click(screen.getByRole('button', { name: 'Edit Beds' }));
    expect(screen.getByRole('textbox', { name: 'Task' })).toHaveAttribute('maxlength', '100');
    expect(screen.getByRole('textbox', { name: 'Instructions' })).toHaveAttribute(
      'maxlength',
      '5000',
    );
    expect(screen.getByRole('textbox', { name: /^New task/ })).toHaveAttribute('maxlength', '100');
    expect(screen.getByRole('textbox', { name: /^New group/ })).toHaveAttribute('maxlength', '100');
  });

  it('#193: a toolbar button adds nothing past the limit', async () => {
    start();
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Edit Beds' }));
    const text = screen.getByRole('textbox', { name: 'Instructions' });
    const full = 'x'.repeat(4999);
    fireEvent.change(text, { target: { value: full } });
    await user.click(screen.getByRole('button', { name: 'Bulleted list' }));
    expect(text).toHaveValue(full);
  });
});
