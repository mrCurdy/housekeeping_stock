import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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
