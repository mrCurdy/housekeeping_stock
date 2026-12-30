import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/context/I18nContext';
import { STORAGE_KEY } from '@/game/storage';
import Game from './Game';

afterEach(() => localStorage.clear());

describe('Game page', () => {
  it('draws the device: a dark screen and every key with a name', () => {
    render(<Game />);
    const lcd = screen.getByRole('img', { name: 'Game screen' });
    expect(lcd.querySelectorAll('[data-cell][data-lit="false"]')).toHaveLength(200);

    const names = [
      'Left',
      'Right',
      'Up',
      'Down',
      'Rotate',
      'Start/Pause',
      'Sound',
      'On/Off',
      'Reset',
    ];
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(names.length);
    buttons.forEach((b) => expect(b).toHaveAccessibleName());
    for (const name of names) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('type', 'button');
    }
  });

  it('the body and every round key carry the raised classes', () => {
    const { container } = render(<Game />);
    const body = container.querySelector('[data-morph="card"]');
    expect(body).toHaveClass('shadow-device', 'bg-device-body');
    for (const button of screen.getAllByRole('button')) {
      expect(button.firstElementChild).toHaveClass(
        'shadow-key',
        'group-active:shadow-key-pressed',
        'group-data-pressed:shadow-key-pressed',
      );
    }
  });

  it.each([
    ['en', 'Arrows', 'Space'],
    ['et', 'Nooled', 'Tühik'],
    ['ru', 'Стрелки', 'Пробел'],
  ])('the key names are translated in %s', (lang, arrows, space) => {
    localStorage.setItem('lang', lang);
    render(
      <I18nProvider>
        <Game />
      </I18nProvider>,
    );
    expect(screen.getByText(arrows)).toBeInTheDocument();
    expect(screen.getByText(space)).toBeInTheDocument();
  });

  it('shows the side panel with the saved speed and level', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ speed: 7, level: 3 }));
    render(<Game />);
    const value = (term: string) => screen.getByText(term).nextElementSibling?.textContent;
    expect(value('Score')).toBe('0');
    expect(value('Record')).toBe('0');
    expect(value('Speed')).toBe('7');
    expect(value('Level')).toBe('3');
    expect(screen.getByText('Next')).toBeInTheDocument();
  });
});
