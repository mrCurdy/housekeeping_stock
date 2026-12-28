import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Spinner, Tabs } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { Inspection } from './rooms/Inspection';
import { RoomSearch } from './rooms/RoomSearch';
import { StatusTab } from './rooms/StatusTab';

const TABS = ['status', 'inspection'] as const;

/**
 * /rooms ("Room statuses", admin only; `AppShell` redirects anyone else): tabs Status · Inspection.
 * The tab is in the URL (`/rooms` = Status, `/rooms/inspection`), so reload and back keep it.
 */
export default function Rooms() {
  const { t } = useI18n();
  const tx = t.rooms;
  const { data, loading, loadError, reload } = useStock();
  const navigate = useNavigate();
  const param = useParams().tab;
  const tab = TABS.find((x) => x === param) ?? 'status';

  // the Inspection search sits on the tab row; leaving the tab (any way) forgets it
  const [search, setSearch] = useState('');
  if (tab !== 'inspection' && search) setSearch('');
  // the room whose card is open on the current tab names the page
  const [openNumber, setOpenNumber] = useState<string | null>(null);

  const content = {
    status: <StatusTab onOpenRoom={setOpenNumber} />,
    inspection: <Inspection search={search} onSearch={setSearch} onOpenRoom={setOpenNumber} />,
  };

  return (
    <>
      <PageHeader
        title={openNumber ? tx.titleOfRoom(tx.tabs[tab], openNumber) : tx.title}
        description={tx.description}
      />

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
          aside={
            tab === 'inspection' &&
            data.rooms.length > 0 && <RoomSearch value={search} onChange={setSearch} />
          }
        />
      )}
    </>
  );
}
