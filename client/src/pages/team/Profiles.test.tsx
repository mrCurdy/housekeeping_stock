import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Profiles: fireworks', () => {
  it('fireworks editor saves text and colours', async () => {
    window.history.replaceState(null, '', '/team/profiles');
    const team = {
      members: [{ id: 'm1', name: 'Anna' }],
      templates: [],
      days: {},
      schedule: {},
    };
    const fetch = mockApp('admin', stockFixture({ team }), (method, path) =>
      method === 'PATCH' && path === '/team/members/m1'
        ? {
            status: 200,
            body: { id: 'm1', name: 'Anna', salute: { text: 'Super, Anna!', colors: 'gold' } },
          }
        : undefined,
    );
    const { default: App } = await import('../../App');
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Fireworks of Anna' }));
    const dialog = await screen.findByRole('dialog');
    const text = within(dialog).getByLabelText('Text');
    expect(text).toHaveAttribute('placeholder', 'Tubli!');
    expect(within(dialog).getByRole('checkbox', { name: 'Fireworks on' })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: 'Theme' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.type(text, 'Super, Anna!');
    await user.click(within(dialog).getByRole('button', { name: 'Gold' }));
    expect(within(dialog).getByRole('button', { name: 'Gold' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Preview plays it right there
    await user.click(within(dialog).getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(document.body.querySelector('.salute')).not.toBeNull());
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.find(
          ([url, init]) => url === '/api/team/members/m1' && init?.method === 'PATCH',
        ),
      ).toBeTruthy(),
    );
    const call = fetch.mock.calls.find(
      ([url, init]) => url === '/api/team/members/m1' && init?.method === 'PATCH',
    );
    expect(JSON.parse(call![1]!.body as string)).toEqual({
      salute: { text: 'Super, Anna!', colors: 'gold' },
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('turning the fireworks off sends off: true', async () => {
    window.history.replaceState(null, '', '/team/profiles');
    const team = {
      members: [{ id: 'm1', name: 'Anna', salute: { colors: 'rainbow' } }],
      templates: [],
      days: {},
      schedule: {},
    };
    const fetch = mockApp('admin', stockFixture({ team } as never));
    const { default: App } = await import('../../App');
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Fireworks of Anna' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Rainbow' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(dialog).getByRole('checkbox', { name: 'Fireworks on' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const call = fetch.mock.calls.find(
        ([url, init]) => url === '/api/team/members/m1' && init?.method === 'PATCH',
      );
      expect(JSON.parse(call![1]!.body as string)).toEqual({
        salute: { colors: 'rainbow', off: true },
      });
    });
  });
});
