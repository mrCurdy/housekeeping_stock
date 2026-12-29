import { PageHeader } from '@/components/layout/PageHeader';
import { useI18n } from '@/context/I18nContext';

/** The pocket game, open to every session (no `perm`) and never a home page. The device comes next. */
export default function Game() {
  const { t } = useI18n();
  return <PageHeader title={t.nav.game} />;
}
