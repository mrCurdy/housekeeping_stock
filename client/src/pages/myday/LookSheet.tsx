import { PALETTES, THEME_PREFERENCES } from '@app/shared';
import { Check } from 'lucide-react';
import { Modal } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/cn';

const OPTION =
  'flex cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary';

/**
 * "My colours" on My day: the member picks a palette (swatch + name) and light/dark/system. Each
 * pick shows at once and is saved to their profile by `ThemeContext` (a member is always bound
 * there on this page), so it follows them to any device.
 */
export function LookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const tx = t.myDay.look;
  const { palette, setPalette, theme, setTheme } = useTheme();
  return (
    <Modal open={open} onClose={onClose} title={tx.title} description={tx.description} size="sm">
      <div className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-fg">{tx.palette}</legend>
          {PALETTES.map((p) => (
            <label key={p} className={OPTION}>
              <input
                type="radio"
                name="look-palette"
                className="sr-only"
                checked={palette === p}
                onChange={() => setPalette(p)}
              />
              <span data-swatch={p} className="h-5 w-5 shrink-0 rounded-full" aria-hidden />
              <span className="flex-1">{t.palette.names[p]}</span>
              <Check
                className={cn('h-4 w-4 text-primary', palette !== p && 'invisible')}
                aria-hidden
              />
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-fg">{tx.theme}</legend>
          <div className="grid grid-cols-3 gap-2">
            {THEME_PREFERENCES.map((th) => (
              <label key={th} className={cn(OPTION, 'justify-center text-center text-sm')}>
                <input
                  type="radio"
                  name="look-theme"
                  className="sr-only"
                  checked={theme === th}
                  onChange={() => setTheme(th)}
                />
                {tx.themes[th]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}
