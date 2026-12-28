import { render, screen } from '@testing-library/react';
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
});
