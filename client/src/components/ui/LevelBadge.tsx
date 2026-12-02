import type { TeamLevel } from '@app/shared';
import { Paintbrush } from 'lucide-react';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';

/** Background, text and border colour of each level (the badge, the "Level up" moment). */
export const LEVEL_TONES: Record<TeamLevel, string> = {
  bronze: 'bg-level-bronze-soft text-level-bronze border-level-bronze',
  silver: 'bg-level-silver-soft text-level-silver border-level-silver',
  gold: 'bg-level-gold-soft text-level-gold border-level-gold',
};

/**
 * A member's daily level: a brush icon in bronze / silver / gold with the level name. `size="lg"`:
 * a big tile (96 px brush over the name), for the "Level up" overlay.
 */
export function LevelBadge({
  level,
  size = 'md',
  className,
}: {
  level: TeamLevel;
  size?: 'md' | 'lg';
  className?: string;
}) {
  const { t } = useI18n();
  const lg = size === 'lg';
  return (
    <span
      data-level={level}
      data-size={size}
      className={cn(
        'font-semibold',
        lg
          ? 'inline-flex flex-col items-center gap-2 rounded-2xl border-2 px-6 py-4 text-2xl'
          : 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm',
        LEVEL_TONES[level],
        className,
      )}
    >
      <Paintbrush className={cn('shrink-0', lg ? 'h-24 w-24' : 'h-4 w-4')} aria-hidden />
      {t.myDay.levels[level]}
    </span>
  );
}
