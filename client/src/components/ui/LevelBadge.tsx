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

/** A member's month level: a brush icon in bronze / silver / gold with the level name. */
export function LevelBadge({ level, className }: { level: TeamLevel; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      data-level={level}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-semibold',
        LEVEL_TONES[level],
        className,
      )}
    >
      <Paintbrush className="h-4 w-4 shrink-0" aria-hidden />
      {t.myDay.levels[level]}
    </span>
  );
}
