import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AddForm,
  Avatar,
  Button,
  ClearableInput,
  ColorSwatches,
  DragGrip,
  FormField,
  Input,
  LevelBadge,
  PhotoViewer,
  ProgressBar,
  ProgressSegments,
  Switch,
} from '.';

describe('UI components', () => {
  it.each([
    ['bronze', 'Bronze brush'],
    ['silver', 'Silver brush'],
    ['gold', 'Golden brush'],
  ] as const)('LevelBadge %s', (level, name) => {
    render(<LevelBadge level={level} />);
    const badge = screen.getByText(name).closest('[data-level]');
    expect(badge).toHaveAttribute('data-level', level);
    expect(badge?.className).toContain(`text-level-${level}`);
  });

  it('LevelBadge size="lg" has a big brush and name', () => {
    render(<LevelBadge level="silver" size="lg" />);
    const badge = screen.getByText('Silver brush').closest('[data-level]');
    expect(badge).toHaveAttribute('data-size', 'lg');
    expect(badge?.querySelector('svg')?.getAttribute('class')).toContain('h-24');
  });

  it('Button shows a spinner and is disabled while loading', () => {
    render(<Button loading>Save</Button>);
    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toBeDisabled();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('FormField links label and error to its control', () => {
    render(
      <FormField label="Email" error="Required">
        <Input />
      </FormField>,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Required');
  });

  it('ColorSwatches picks a colour or none', async () => {
    const onChange = vi.fn();
    const names = { green: 'Green', blue: 'Blue' } as Record<string, string>;
    render(
      <ColorSwatches
        value="green"
        onChange={onChange}
        label="Colour"
        names={new Proxy(names, { get: (o, k: string) => o[k] ?? k }) as never}
        noneLabel="No colour"
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Colour' });
    expect(screen.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
    expect(group.children).toHaveLength(11);
    await userEvent.click(screen.getByRole('radio', { name: 'Blue' }));
    expect(onChange).toHaveBeenLastCalledWith('blue');
    await userEvent.click(screen.getByRole('radio', { name: 'No colour' }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('Switch toggles', async () => {
    const onChange = vi.fn();
    render(<Switch label="Dark" checked={false} onCheckedChange={onChange} />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('AddForm adds the trimmed name and clears itself', async () => {
    const onAdd = vi.fn(() => true);
    render(<AddForm placeholder="New item" label="Add" onAdd={onAdd} />);
    const input = screen.getByRole('textbox', { name: 'New item' });
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).not.toHaveBeenCalled();
    await userEvent.type(input, '  Towels  ');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAdd).toHaveBeenCalledWith('Towels');
    expect(input).toHaveValue('');
  });

  it('ClearableInput shows × only with onClear, and × calls it', async () => {
    const onClear = vi.fn();
    const { rerender } = render(<ClearableInput value="5" onCommit={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Clear manual value' })).not.toBeInTheDocument();
    rerender(<ClearableInput value="5" onCommit={() => {}} onClear={onClear} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear manual value' }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('Avatar takes its colour from the avatar tokens', () => {
    render(<Avatar name="Anna Berg" />);
    const el = screen.getByTitle('Anna Berg');
    expect(el.className).toContain('avatar-bg');
    expect(el.className).toContain('text-avatar-fg');
    expect(el.style.getPropertyValue('--avatar-h')).not.toBe('');
    expect(el.getAttribute('style')).not.toContain('oklch');
  });

  it('danger Button uses text-danger-fg', () => {
    render(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('text-danger-fg');
  });

  it('DragGrip is a labelled button that shows grabbing while dragging', () => {
    const { rerender } = render(
      <DragGrip aria-label="Drag Bob" title="Drag" data-x="1" className="-ml-3" />,
    );
    const b = screen.getByRole('button', { name: 'Drag Bob' });
    expect(b).toHaveAttribute('type', 'button');
    expect(b).toHaveAttribute('data-x', '1');
    expect(b.className).toContain('cursor-grab');
    expect(b.className).toContain('h-9');
    expect(b.className).toContain('-ml-3');
    expect(b.className).not.toContain('cursor-grabbing');
    rerender(<DragGrip aria-label="Drag Bob" dragging />);
    expect(screen.getByRole('button').className).toContain('cursor-grabbing');
  });
});

describe('PhotoViewer', () => {
  const photos = [
    { id: 'a', thumb: '/thumb-a', full: '/full-a', caption: 'One' },
    { id: 'b', thumb: '/thumb-b', full: '/full-b', caption: 'Two' },
    { id: 'c', thumb: '/thumb-c', full: '/full-c', caption: 'Three' },
  ];

  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the counter and caption, keeps the thumb until the full photo loads', () => {
    render(<PhotoViewer photos={photos} index={0} onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Photos' })).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(document.querySelector('img[src="/thumb-a"]')).toBeInTheDocument();
    const full = screen.getByAltText('One');
    expect(full.className).toContain('opacity-0');
    fireEvent.load(full);
    expect(full.className).toContain('opacity-100');
  });

  it('moves with arrow keys and closes with Esc', () => {
    const onClose = vi.fn();
    render(<PhotoViewer photos={photos} index={0} onClose={onClose} />);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    });
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    });
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.history.back).toHaveBeenCalled();
  });

  it('#158: the current photo is the one in view, also when opened in the middle', () => {
    render(<PhotoViewer photos={photos} index={1} onClose={() => {}} />);
    /** Where the slide of the current photo is, in screen widths. */
    const place = (caption: string) => {
      const slide = screen.getByAltText(caption).closest<HTMLElement>('[style*="left"]')!;
      const track = slide.parentElement!.style.transform.match(/calc\((-?\d+)%/)!;
      return parseFloat(slide.style.left) + Number(track[1]);
    };
    expect(place('Two')).toBe(0);
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
    expect(place('Three')).toBe(0);
  });

  it('pushes a history entry and closes on the back gesture', () => {
    const onClose = vi.fn();
    render(<PhotoViewer photos={photos} index={1} onClose={onClose} />);
    expect(window.history.state?.fomkaPhotoViewer).toBe(true);
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    act(() => window.dispatchEvent(new PopStateEvent('popstate')));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('swipes to the next photo and closes on a downward swipe at 1×', () => {
    const onClose = vi.fn();
    render(<PhotoViewer photos={photos} index={0} onClose={onClose} />);
    const one = screen.getByAltText('One');
    fireEvent.pointerDown(one, { pointerId: 1, button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(one, { pointerId: 1, clientX: 60, clientY: 105 });
    fireEvent.pointerUp(one, { pointerId: 1, clientX: 60, clientY: 105 });
    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    const two = screen.getByAltText('Two');
    fireEvent.pointerDown(two, { pointerId: 2, button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(two, { pointerId: 2, clientX: 100, clientY: 260 });
    fireEvent.pointerUp(two, { pointerId: 2, clientX: 100, clientY: 260 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('toggles the top bar and caption on a tap', () => {
    render(<PhotoViewer photos={photos} index={0} onClose={() => {}} />);
    const one = screen.getByAltText('One');
    fireEvent.pointerDown(one, { pointerId: 1, button: 0, clientX: 50, clientY: 50 });
    fireEvent.pointerUp(one, { pointerId: 1, button: 0, clientX: 50, clientY: 50 });
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();

    fireEvent.pointerDown(one, { pointerId: 2, button: 0, clientX: 220, clientY: 220 });
    fireEvent.pointerUp(one, { pointerId: 2, button: 0, clientX: 220, clientY: 220 });
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});

describe('Progress (#253)', () => {
  it('ProgressBar: a success fill of the given width on a visible track', () => {
    render(<ProgressBar percent={20} role="progressbar" aria-label="Done" />);
    const bar = screen.getByRole('progressbar', { name: 'Done' });
    expect(bar).toHaveClass('bg-border', 'rounded-full');
    expect(bar.firstElementChild).toHaveClass('bg-success');
    expect(bar.firstElementChild).toHaveStyle({ width: '20%' });
  });

  it('ProgressSegments: one segment per part, done ones success', () => {
    const { container } = render(<ProgressSegments parts={[true, false]} />);
    const [a, b] = container.querySelector('[data-segments]')!.children;
    expect(a).toHaveClass('bg-success');
    expect(b).toHaveClass('bg-border');
  });
});
