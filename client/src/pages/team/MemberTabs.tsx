import type { MemberLoad, TeamDayTask, TeamLevel, TeamMember } from '@app/shared';
import { useEffect, useState, type DragEvent } from 'react';
import { Card, Tabs } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { MemberPanel } from './MemberPanel';
import { BOARD_DRAGS } from './TaskCard';
import { carriesAny } from './useDropTarget';

/** How long a drag must hover a tab label before that tab opens. */
export const TAB_HOVER_OPEN_MS = 600;

export interface MemberTabEntry {
  member: TeamMember;
  tasks: TeamDayTask[];
  load: MemberLoad;
  level: TeamLevel;
}

interface Props {
  date: string;
  entries: MemberTabEntry[];
  /** Assign targets for the cards' menus. */
  members: TeamMember[];
  /** A drop into `memberId`'s list, before task `beforeId` if given (a tab label: append). */
  onDrop: (e: DragEvent, memberId: string, beforeId?: string) => void;
  /** The open tab (the board owns it: the Day cards' "→" targets it). */
  active: string;
  onPick: (memberId: string) => void;
}

/**
 * The Employees window: one tab per member shown that day, labelled "name 6 h 50 min / 8 h" (red
 * when over), the open tab's panel = `MemberPanel`. A tab label is a drop target too (assigns without
 * switching tab); hovering one while dragging opens it after `TAB_HOVER_OPEN_MS`. The last picked tab
 * is kept while the board is mounted; a member not shown on the chosen day falls back to the first tab.
 * A member's board colour (#054) shows as a dot before the name and tints the tab while it's open.
 */
export function MemberTabs({ date, entries, members, onDrop, active, onPick }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const [overTab, setOverTab] = useState<string>();

  useEffect(() => {
    if (!overTab || overTab === active) return;
    const timer = setTimeout(() => onPick(overTab), TAB_HOVER_OPEN_MS);
    return () => clearTimeout(timer);
  }, [overTab, active, onPick]);

  const items = entries.map(({ member, tasks, load, level }) => {
    const scheduled = Math.round(load.hours * 60);
    const id = member.id;
    /** #054: the admin's board colour for this member. */
    const colour = member.color && ROOM_COLOR_CLASSES[member.color];
    return {
      value: id,
      label: (
        <>
          {colour && (
            <span
              aria-hidden
              className={cn('mr-1.5 inline-block h-2.5 w-2.5 rounded-full', colour.dot)}
            />
          )}
          <span className="font-medium">{member.name}</span>{' '}
          <span className={cn('text-xs', load.over && 'text-danger')}>
            {tx.load(t.myDay.duration(load.minutes), t.myDay.duration(scheduled))}
          </span>
        </>
      ),
      tabProps: {
        className: cn(
          'shrink-0 whitespace-nowrap',
          colour && active === id && colour.soft,
          overTab === id && 'ring-2 ring-primary',
        ),
        onDragOver: (e: DragEvent<HTMLButtonElement>) => {
          if (!carriesAny(e, BOARD_DRAGS)) return;
          e.preventDefault();
          e.stopPropagation();
          setOverTab(id);
        },
        onDragLeave: (e: DragEvent<HTMLButtonElement>) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setOverTab((o) => (o === id ? undefined : o));
        },
        onDrop: (e: DragEvent<HTMLButtonElement>) => {
          setOverTab(undefined);
          if (!carriesAny(e, BOARD_DRAGS)) return;
          e.preventDefault();
          e.stopPropagation();
          onDrop(e, id);
        },
      },
      content: (
        <MemberPanel
          date={date}
          member={member}
          tasks={tasks}
          load={load}
          level={level}
          members={members}
          onDrop={(e, before) => onDrop(e, id, before)}
        />
      ),
    };
  });

  return (
    <Card className="flex min-h-0 min-w-0 flex-1 flex-col p-3">
      <Tabs
        items={items}
        value={active}
        onValueChange={onPick}
        label={tx.members}
        listClassName="flex max-w-full self-start overflow-x-auto"
        className="flex min-h-0 flex-1 flex-col"
        panelClassName="flex min-h-0 flex-1 flex-col pt-3"
      />
    </Card>
  );
}
