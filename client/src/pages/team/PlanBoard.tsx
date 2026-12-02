import { CalendarCheck, Library, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardBody, CardHeader, CardTitle, EmptyState } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';

/** One column of the board: a heading and, for now, its empty state. */
function Column({ title, empty, icon }: { title: string; empty: string; icon: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardBody>
        <EmptyState icon={icon} title={empty} />
      </CardBody>
    </Card>
  );
}

/**
 * The Plan tab: task library → the day's pool → the scheduled members. Only the frame so far
 * (headings and empty states); the columns are filled by later issues.
 */
export function PlanBoard() {
  const tx = useI18n().t.team.plan;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
      <Column title={tx.library} empty={tx.libraryEmpty} icon={<Library />} />
      <Column title={tx.day} empty={tx.dayEmpty} icon={<CalendarCheck />} />
      <Column title={tx.members} empty={tx.membersEmpty} icon={<Users />} />
    </div>
  );
}
