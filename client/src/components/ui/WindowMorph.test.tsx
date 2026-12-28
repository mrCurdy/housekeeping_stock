import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CatButton } from '@/components/layout/CatButton';
import { ConfirmProvider, useConfirm } from '@/context/ConfirmContext';
import { I18nProvider } from '@/context/I18nContext';
import { ToastProvider, useToast } from '@/context/ToastContext';
import { installShims } from '@/test/render';
import { Dropdown } from './Dropdown';
import { Modal } from './Modal';
import { PhotoViewer } from './PhotoViewer';

const layers = () => document.querySelectorAll<HTMLElement>('[data-morph-layer]');
const leftovers = () =>
  document.querySelectorAll('[data-morph-layer], [data-morph-shell], [data-window-morph]');
const settled = () => waitFor(() => expect(leftovers()).toHaveLength(0), { timeout: 3000 });
const press = async (name: string | RegExp) => {
  const button = screen.getByRole('button', { name });
  await act(async () => void fireEvent.click(button));
};
/** The box the first shape starts from and ends at. */
const way = (layer: HTMLElement) => {
  const blob = layer.querySelector('[data-morph-blob]')!;
  const i = animate.mock.contexts.indexOf(blob as never);
  const frames = animate.mock.calls[i]![0] as { width: string }[];
  return [frames[0]!.width, frames.at(-1)!.width];
};

const animate = vi.fn((..._args: unknown[]) => ({ cancel() {} }) as unknown as Animation);
let reduced = false;

/** jsdom has no layout: a window is 300 px wide, everything else 100 px, a closed dialog nothing. */
beforeEach(() => {
  reduced = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') && reduced,
    addEventListener() {},
    removeEventListener() {},
  }));
  installShims();
  animate.mockClear();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.isConnected || this.closest('dialog:not([open])')) return new DOMRect();
    const size = this.matches('dialog, [role="menu"], [role="dialog"], [role="status"]')
      ? 300
      : 100;
    return new DOMRect(10, 10, size, size);
  });
  Element.prototype.animate = animate as unknown as Element['animate'];
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  window.innerWidth = 1024;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Dialogs() {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  const [picked, setPicked] = useState(false);
  return (
    <>
      <button onClick={() => setOuter(true)}>Open</button>
      <Dropdown
        trigger={(props) => <button {...props}>More</button>}
        items={[{ label: 'Pick', onSelect: () => setPicked(true) }]}
      />
      {outer && (
        <Modal open onClose={() => setOuter(false)} title="Outer">
          <input aria-label="Name" />
          <button onClick={() => setInner(true)}>Deeper</button>
          <Modal open={inner} onClose={() => setInner(false)} title="Inner" />
        </Modal>
      )}
      <Modal open={picked} onClose={() => setPicked(false)} title="Picked" />
    </>
  );
}
const show = (ui = <Dialogs />) => render(<I18nProvider>{ui}</I18nProvider>);
const dialog = (name: string) =>
  screen.getByRole('heading', { name }).closest<HTMLDialogElement>('dialog')!;
const closeIn = (el: HTMLElement) =>
  act(async () => void fireEvent.click(within(el).getByRole('button', { name: 'Close' })));

describe('windows grow out of their trigger and return (#157)', () => {
  it('a dialog: usable at once, back into its button when it is unmounted', async () => {
    show();
    expect(layers()).toHaveLength(0);
    await press('Open');
    expect(dialog('Outer').open).toBe(true);
    expect(layers()).toHaveLength(1);
    expect(dialog('Outer')).toContainElement(layers()[0]!);
    expect(layers()[0]!.querySelector('filter')).not.toBeNull();
    expect(way(layers()[0]!)).toEqual(['100.0px', '300.0px']);
    const input = screen.getByLabelText('Name');
    input.focus();
    fireEvent.change(input, { target: { value: 'Ann' } });
    await settled();
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Ann');

    await closeIn(dialog('Outer'));
    expect(screen.queryByRole('heading', { name: 'Outer' })).toBeNull();
    expect(layers()).toHaveLength(1);
    expect(layers()[0]!.parentElement).toBe(document.body);
    expect(layers()[0]).toHaveAttribute('inert');
    expect(layers()[0]!.textContent).toContain('Outer');
    expect(way(layers()[0]!)).toEqual(['300.0px', '100.0px']);
    await settled();
  });

  it('a dialog over a dialog returns into it, above it, also after Esc', async () => {
    show();
    await press('Open');
    await press('Deeper');
    await settled();
    await act(
      async () => void fireEvent(dialog('Inner'), new Event('cancel', { cancelable: true })),
    );
    expect(screen.queryByRole('heading', { name: 'Inner' })).toBeNull();
    expect(dialog('Outer').open).toBe(true);
    expect(layers()).toHaveLength(1);
    expect(dialog('Outer')).toContainElement(layers()[0]!);
    expect(layers()[0]!.textContent).toContain('Inner');
    await settled();
  });

  it('a menu: out of its button and back with Esc; fast clicks leave one move', async () => {
    show();
    await press('More');
    expect(screen.getByRole('menu')).toContainElement(layers()[0]!);
    expect(way(layers()[0]!)).toEqual(['100.0px', '300.0px']);
    await settled();
    await act(async () => void fireEvent.keyDown(document, { key: 'Escape' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(way(layers()[0]!)).toEqual(['300.0px', '100.0px']);
    for (let i = 0; i < 5; i++) {
      await press('More');
      expect(layers()).toHaveLength(1);
    }
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await settled();
  });

  it('a menu item that opens a dialog: the menu becomes the dialog, which returns into the button', async () => {
    show();
    await press('More');
    await settled();
    await act(async () => void fireEvent.click(screen.getByRole('menuitem', { name: 'Pick' })));
    expect(layers()).toHaveLength(1);
    expect(dialog('Picked')).toContainElement(layers()[0]!);
    expect(layers()[0]!.textContent).toContain('Pick');
    expect(way(layers()[0]!)).toEqual(['300.0px', '300.0px']);
    await settled();
    await closeIn(dialog('Picked'));
    expect(way(layers()[0]!)).toEqual(['300.0px', '100.0px']);
    await settled();
  });

  it('a question keeps its words while it leaves', async () => {
    function Ask() {
      const confirm = useConfirm();
      return <button onClick={() => void confirm({ title: 'Remove it?' })}>Remove</button>;
    }
    show(
      <ConfirmProvider>
        <Ask />
      </ConfirmProvider>,
    );
    await press('Remove');
    expect(layers()).toHaveLength(1);
    await settled();
    await press('Cancel');
    expect(layers()[0]!.textContent).toContain('Remove it?');
    await settled();
  });

  it('a toast comes out of the edge and returns into it', async () => {
    function Say() {
      const toast = useToast();
      return <button onClick={() => toast.success('Saved')}>Save</button>;
    }
    show(
      <ToastProvider>
        <Say />
      </ToastProvider>,
    );
    await press('Save');
    const toast = screen.getByRole('status');
    expect(toast).toContainElement(layers()[0]!);
    await settled();
    await press('Dismiss');
    expect(screen.queryByRole('status')).toBeNull();
    expect(layers()).toHaveLength(1);
    expect(layers()[0]!.textContent).toContain('Saved');
    await settled();
  });

  it('the photo viewer and the cat', async () => {
    function Photos() {
      const [on, setOn] = useState(false);
      return (
        <>
          <CatButton />
          <button onClick={() => setOn(true)}>Photo</button>
          {on && (
            <PhotoViewer
              photos={[{ id: 'a', thumb: 'a.jpg', full: 'b.jpg' }]}
              onClose={() => setOn(false)}
            />
          )}
        </>
      );
    }
    show(<Photos />);
    await press('Photo');
    expect(screen.getByRole('dialog')).toContainElement(layers()[0]!);
    await settled();
    await act(async () => void fireEvent.keyDown(window, { key: 'Escape' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(layers()).toHaveLength(1);
    await settled();

    await press(/cat/);
    expect(layers()).toHaveLength(0); // not before it has loaded
    await act(async () => void fireEvent.load(screen.getByAltText('Random cat')));
    expect(layers()).toHaveLength(1);
    await settled();
  });

  it('phone: one shape, no goo; reduced motion: nothing moves', async () => {
    window.innerWidth = 390;
    show();
    await press('Open');
    expect(layers()[0]!.querySelectorAll('[data-morph-blob]')).toHaveLength(1);
    expect(layers()[0]!.querySelector('filter')).toBeNull();
    await settled();
    reduced = true;
    await closeIn(dialog('Outer'));
    expect(leftovers()).toHaveLength(0);
    await press('More');
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(leftovers()).toHaveLength(0);
  });
});
