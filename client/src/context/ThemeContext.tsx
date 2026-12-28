import { type MemberLook, type Palette, PALETTES, type ThemePreference } from '@app/shared';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_INK, paintFavicon } from '@/lib/favicon';

/** Colour schemes (shared, so the server can check a member's look); CSS under `[data-palette]`. */
export { PALETTES, type Palette, type ThemePreference };

/**
 * A logged-in member's own look (`AuthContext` binds it): while bound, it wins over the device's
 * choice and a change goes to `save` (the profile) instead of `localStorage`.
 */
export interface MemberLookBinding {
  look: MemberLook;
  save(change: MemberLook): void;
}

interface ThemeState {
  theme: ThemePreference;
  setTheme(t: ThemePreference): void;
  palette: Palette;
  setPalette(p: Palette): void;
  /** null = no member: back to the device's own choice. */
  bindMember(binding: MemberLookBinding | null): void;
}

const ThemeContext = createContext<ThemeState | null>(null);

const readStored = (): ThemePreference => {
  try {
    return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
};

const readPalette = (): Palette => {
  try {
    const v = localStorage.getItem('palette');
    return PALETTES.find((p) => p === v) ?? 'aurora';
  } catch {
    return 'aurora';
  }
};

const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [deviceTheme, setDeviceTheme] = useState<ThemePreference>(readStored);
  const [devicePalette, setDevicePalette] = useState<Palette>(readPalette);
  const [member, setMember] = useState<MemberLookBinding | null>(null);
  const theme = member ? (member.look.theme ?? 'light') : deviceTheme;
  const palette = member ? (member.look.palette ?? 'aurora') : devicePalette;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    // The default scheme is the plain :root tokens, so it needs no attribute.
    if (palette === 'aurora') delete document.documentElement.dataset.palette;
    else document.documentElement.dataset.palette = palette;
  }, [palette]);

  // The phone browser's own bar takes the colour of the top of the page, the tab icon the accent.
  // Declared after the two effects above: the tokens are read once the new look is on <html>.
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const top = token('--glow-top');
    if (top) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top);
    const accent = token('--check-fill');
    if (accent) paintFavicon(accent, token('--brand-ink') || DEFAULT_INK);
  }, [theme, palette]);

  const value = useMemo<ThemeState>(
    () => ({
      theme,
      setTheme: (t) => {
        if (member) {
          setMember({ ...member, look: { ...member.look, theme: t } });
          member.save({ theme: t });
          return;
        }
        setDeviceTheme(t);
        store('theme', t);
      },
      palette,
      setPalette: (p) => {
        if (member) {
          setMember({ ...member, look: { ...member.look, palette: p } });
          member.save({ palette: p });
          return;
        }
        setDevicePalette(p);
        store('palette', p);
      },
      bindMember: setMember,
    }),
    [theme, palette, member],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

const noBinding = () => {};
/** `bindMember`, or a no-op outside a `<ThemeProvider>` (AuthContext, rendered bare in some tests). */
export const useBindMemberLook = () => use(ThemeContext)?.bindMember ?? noBinding;

export function useTheme() {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
