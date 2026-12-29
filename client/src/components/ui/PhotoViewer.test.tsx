import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installShims } from '@/test/render';
import { PhotoViewer } from './PhotoViewer';

const photos = [{ id: 'a', thumb: '/thumb-a', full: '/full-a', caption: 'One' }];

beforeEach(() => {
  installShims();
  window.history.replaceState(null, '', '/');
});
afterEach(() => vi.unstubAllGlobals());

describe('PhotoViewer in a dialog and in dev', () => {
  it('#190: inside an open dialog the viewer is in that dialog', () => {
    const dialog = document.createElement('dialog');
    dialog.open = true;
    document.body.append(dialog);
    const { unmount } = render(<PhotoViewer photos={photos} onClose={() => {}} />);
    expect(dialog).toContainElement(screen.getByRole('dialog', { name: 'Photos' }));
    unmount();
    dialog.remove();
  });

  it('#191: stays open under StrictMode (npm run dev), and closing leaves no history entry', async () => {
    const onClose = vi.fn();
    /** jsdom traverses the history a moment later. */
    const traversed = () => act(() => new Promise((done) => setTimeout(done, 50)));
    // A real browser answers this `back()` with a `popstate` the second run takes for the gesture.
    const back = vi.spyOn(window.history, 'back');
    render(
      <StrictMode>
        <PhotoViewer photos={photos} onClose={onClose} />
      </StrictMode>,
    );
    await traversed();
    expect(back).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await traversed();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(window.history.state).toBeNull();
  });
});
