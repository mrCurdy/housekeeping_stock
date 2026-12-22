import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { DateSwitcher } from '@/components/layout/DateSwitcher';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Spinner, Tabs } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { PlanBoard } from './team/PlanBoard';
import { Profiles } from './team/Profiles';
import { Schedule } from './team/Schedule';

const TABS = ['plan', 'schedule', 'profiles'] as const;
type Tab = (typeof TABS)[number];

/**
 * The admin's Team page: tabs Plan · Schedule · Profiles. The tab is in the URL (`/team` = Plan,
 * `/team/schedule`, `/team/profiles`), so a reload keeps it.
 */
export default function Team() {
  const { t } = useI18n();
  const tx = t.team;
  const { loading, loadError, reload } = useStock();
  const navigate = useNavigate();
  const param = useParams().tab;
  const tab: Tab = TABS.find((x) => x === param) ?? 'plan';

  const content: Record<Tab, ReactNode> = {
    plan: <PlanBoard />,
    schedule: <Schedule />,
    profiles: <Profiles />,
  };

  return (
    <>
      <PageHeader title={tx.title} description={tx.description} />

      {loadError && (
        <Alert tone="danger" title={t.common.loadFailed} className="mb-6">
          {loadError}{' '}
          <Button variant="link" onClick={() => void reload()}>
            {t.common.tryAgain}
          </Button>
        </Alert>
      )}

      {loading ? (
        <div className="flex justify-center py-24 text-fg-muted">
          <Spinner />
        </div>
      ) : (
        <Tabs
          value={tab}
          aside={tab === 'plan' ? <DateSwitcher /> : undefined}
          onValueChange={(v) => void navigate(v === 'plan' ? '/team' : `/team/${v}`)}
          items={TABS.map((value) => ({ value, label: tx.tabs[value], content: content[value] }))}
        />
      )}
    </>
  );
}
