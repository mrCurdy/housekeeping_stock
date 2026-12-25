import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 1024px)'; // Tailwind `lg`

// false where matchMedia is missing (jsdom)
const media = () => (typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null);

const subscribe = (onChange: () => void) => {
  const list = media();
  list?.addEventListener('change', onChange);
  return () => list?.removeEventListener('change', onChange);
};

/** The window is at least `lg` wide, for layouts that CSS alone can't switch. */
export const useIsDesktop = () => useSyncExternalStore(subscribe, () => !!media()?.matches);
