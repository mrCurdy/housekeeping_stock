import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createMatrix, sprite, stamp } from '@/game/matrix';
import { Lcd } from './Lcd';

const lit = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-cell]')].map((c) => c.getAttribute('data-lit') === 'true');

describe('Lcd', () => {
  it('has 200 cells that mirror the matrix, row by row', () => {
    const matrix = stamp(createMatrix(), sprite(['##', '.#']), 8, 18);
    const { container, rerender } = render(<Lcd matrix={matrix} label="Screen" />);
    expect(lit(container)).toEqual(matrix.flat());
    expect(lit(container)).toHaveLength(200);

    const other = stamp(createMatrix(), sprite(['#']), 0, 0);
    rerender(<Lcd matrix={other} label="Screen" />);
    expect(lit(container)).toEqual(other.flat());
  });
});
