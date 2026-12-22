import { useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, EmptyState, Spinner, Tabs } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { Inspection } from './rooms/Inspection';

const TABS = ['status', 'inspection'] as const;

/**
 * /rooms ("Room statuses", admin only; `AppShell` redirects anyone else): tabs Status · Inspection.
 * The tab is in the URL (`/rooms` = Status, `/rooms/inspection`), so reload and back keep it.
 */
export default function Rooms() {
  const { t } = useI18n();
  const tx = t.rooms;
  const { loading, loadError, reload } = useStock();
  const navigate = useNavigate();
  const param = useParams().tab;
  const tab = TABS.find((x) => x === param) ?? 'status';

  const content = {
    status: (
      <Card>
        <EmptyState title={tx.statusSoon} />
      </Card>
    ),
    inspection: <Inspection />,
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
          onValueChange={(v) => void navigate(v === 'status' ? '/rooms' : `/rooms/${v}`)}
          items={TABS.map((value) => ({ value, label: tx.tabs[value], content: content[value] }))}
        />
      )}
    </>
  );
}
