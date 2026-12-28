import { type MemberLook, type Palette, PALETTES, type ThemePreference } from '@app/shared';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';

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
  resolved: 'light' | 'dark' | 'aurora';
  setTheme(t: ThemePreference): void;
  palette: Palette;
  setPalette(p: Palette): void;
  /** null = no member: back to the device's own choice. */
  bindMember(binding: MemberLookBinding | null): void;
}

const ThemeContext = createContext<ThemeState | null>(null);
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

const readStored = (): ThemePreference => {
  try {
    const v = localStorage.getItem('theme');
    return v === 'light' || v === 'dark' || v === 'aurora' ? v : 'system';
  } catch {
    return 'system';
  }
};

const readPalette = (): Palette => {
  try {
    const v = localStorage.getItem('palette');
    return PALETTES.find((p) => p === v) ?? 'violet';
  } catch {
    return 'violet';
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
  const theme = member ? (member.look.theme ?? 'system') : deviceTheme;
  const palette = member ? (member.look.palette ?? 'violet') : devicePalette;
  const [systemDark, setSystemDark] = useState(() => media().matches);

  useEffect(() => {
    const mq = media();
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
  }, [resolved]);

  useEffect(() => {
    // The default scheme is the plain :root tokens, so it needs no attribute.
    if (palette === 'violet') delete document.documentElement.dataset.palette;
    else document.documentElement.dataset.palette = palette;
  }, [palette]);

  const value = useMemo<ThemeState>(
    () => ({
      theme,
      resolved,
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
    [theme, resolved, palette, member],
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
