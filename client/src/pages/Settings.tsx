import { PIN_ROLES } from '@app/shared';
import { KeyRound } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  Spinner,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { DataCard } from './settings/DataCard';
import { PinForm } from './settings/PinForm';
import { QrCard } from './settings/QrCard';
import { RolesCard } from './settings/RolesCard';
import { RoomSetupCard } from './settings/RoomSetupCard';
import { SaluteCard } from './settings/SaluteCard';
import { TeamLevelsCard } from './settings/TeamLevelsCard';

/** /settings (admin only; `AppShell` redirects anyone else): the admin, housekeeper and reception PINs, what those two roles may do, the QR code for counting, Excel/Backup/Restore, the fireworks text, the team level thresholds, the room cards' master setup. */
export default function Settings() {
  const { can } = useAuth();
  const { t } = useI18n();
  const tx = t.settings;
  // Before a successful load a card would show the defaults, and saving would keep them (#226)
  const { loaded, loadError, reload } = useStock();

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
      <div className="flex flex-col gap-6">
        {can('pins') && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-fg-muted" />
                {tx.pins.title}
              </CardTitle>
              <CardDescription>{tx.pins.description}</CardDescription>
            </CardHeader>
            <CardBody className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
              {PIN_ROLES.map((role) => (
                <PinForm key={role} role={role} />
              ))}
            </CardBody>
          </Card>
        )}
        {loaded && can('pins') && <RolesCard />}
        {can('qr') && <QrCard />}
        {loaded && (
          <>
            <DataCard />
            {can('setup') && <SaluteCard />}
            {can('team') && <TeamLevelsCard />}
            {can('setup') && <RoomSetupCard />}
          </>
        )}
        {!loaded && !loadError && (
          <div className="flex justify-center py-12 text-fg-muted">
            <Spinner />
          </div>
        )}
      </div>
    </>
  );
}
