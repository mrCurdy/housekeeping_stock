/** H10: StockContext when requests fail or the network is gone */
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStock } from '@/context/StockContext';
import { stockFixture, today } from '@/test/fixtures';
import { renderPage } from '@/test/render';

afterEach(() => vi.unstubAllGlobals());

function Notes() {
  const { data, loading, loadError, setNote } = useStock();
  if (loading) return <p>loading</p>;
  return (
    <>
      <output aria-label="note">{data.notes[today] ?? 'none'}</output>
      <output aria-label="load error">{loadError ?? 'none'}</output>
      <button onClick={() => setNote(today, 'mine')}>write</button>
    </>
  );
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const note = () => screen.getByRole('status', { name: 'note' });
const loadError = () => screen.getByRole('status', { name: 'load error' });
const poll = () => act(async () => void window.dispatchEvent(new Event('focus')));

describe('H10 offline', () => {
  it('keeps the data, says so, and drops the unsaved change once back online', async () => {
    let online = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (!online) throw new TypeError('Failed to fetch');
        if (url === '/api/auth/me') return json(200, { role: 'admin' });
        return json(200, stockFixture({ notes: { [today]: 'saved' } }));
      }),
    );
    renderPage(<Notes />);
    await waitFor(() => expect(note()).toHaveTextContent('saved'));

    online = false;
    await act(async () => screen.getByRole('button', { name: 'write' }).click());
    expect(await screen.findByText('Not saved')).toBeInTheDocument();
    await waitFor(() => expect(loadError()).not.toHaveTextContent('none'));
    expect(note()).toHaveTextContent('mine');

    online = true;
    await poll();
    await waitFor(() => expect(note()).toHaveTextContent('saved'));
    expect(loadError()).toHaveTextContent('none');
  });
});

describe('H10 401 in the middle of an edit', () => {
  it('goes to the PIN screen', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (init?.method === 'PUT') return json(401, { error: { code: 'UNAUTHORIZED' } });
        if (url === '/api/auth/me') return json(200, { role: 'admin' });
        return json(200, stockFixture());
      }),
    );
    renderPage(<Notes />);
    await waitFor(() => expect(note()).toHaveTextContent('none'));
    await act(async () => screen.getByRole('button', { name: 'write' }).click());
    await waitFor(() =>
      expect(screen.queryByRole('status', { name: 'note' })).not.toBeInTheDocument(),
    );
  });
});
