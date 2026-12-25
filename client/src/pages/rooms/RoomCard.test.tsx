import type { StockData } from '@app/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStock } from '@/context/StockContext';
import { mockPageApi, stockFixture } from '@/test/fixtures';
import { renderPage } from '@/test/render';
import { RoomCard } from './RoomCard';

const grouped = () =>
  stockFixture({
    rooms: [{ id: 'r2', number: '2' }],
    roomUnitGroups: [
      { id: 'bath', name: 'Bathroom' },
      { id: 'tech', name: 'Electronics' },
    ],
    roomUnits: [
      { id: 'tap', name: 'Tap', group: 'bath' },
      { id: 'sink', name: 'Sink', group: 'bath' },
      { id: 'tv', name: 'TV', group: 'tech' },
    ],
  });

function Card() {
  const room = useStock().data.rooms[0];
  return room ? <RoomCard room={room} /> : null;
}

const open = async (data: StockData) => {
  mockPageApi({ data });
  renderPage(<Card />);
  await screen.findByRole('article', { name: 'Room 2' });
};

const status = (unit: string) =>
  screen.queryByRole('combobox', { name: `Status of ${unit} in room 2` });

afterEach(() => vi.unstubAllGlobals());

describe('RoomCard unit groups', () => {
  it('unit groups collapse and expand from their heading', async () => {
    const user = userEvent.setup();
    await open(grouped());
    const toggle = screen.getByRole('button', { name: 'Collapse group Bathroom' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(status('Tap')).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(status('Tap')).not.toBeInTheDocument();
    expect(status('TV')).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(status('Tap')).toBeInTheDocument();
  });

  it('a single group has no toggle', async () => {
    await open(
      stockFixture({
        rooms: [{ id: 'r2', number: '2' }],
        roomUnits: [{ id: 'door', name: 'Door' }],
      }),
    );
    expect(status('Door')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /group/i })).not.toBeInTheDocument();
  });

  it('the collapsed group keeps its name and unit count', async () => {
    const user = userEvent.setup();
    await open(grouped());
    await user.click(screen.getByRole('button', { name: 'Collapse group Bathroom' }));
    const toggle = screen.getByRole('button', { name: 'Expand group Bathroom · 2' });
    expect(toggle).toHaveTextContent('Bathroom · 2');
  });
});
