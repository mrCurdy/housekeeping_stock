import { TriangleAlert } from 'lucide-react';
import { useRouteError } from 'react-router';
import { Button, EmptyState } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';

const KEY = 'chunkReloadAt';
const CHUNK_MESSAGE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

/** A lazy page's import() failed (its file changed after this tab loaded). */
export function isChunkLoadError(err: unknown): boolean {
  return err instanceof Error && CHUNK_MESSAGE.test(err.message);
}

/** Reload the page, but not twice within 10 s (no reload loop). Returns whether it reloaded. */
export function reloadOnce(): boolean {
  const last = Number(sessionStorage.getItem(KEY) ?? 0);
  if (Date.now() - last < 10_000) return false;
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
  return true;
}

/** Route `ErrorBoundary`: a stale chunk reloads once by itself; any other error gets a friendly screen. */
export default function RouteError() {
  const { t } = useI18n();
  const error = useRouteError();
  if (isChunkLoadError(error)) reloadOnce();
  return (
    <EmptyState
      className="py-24"
      icon={<TriangleAlert />}
      title={t.errors.pageLoadTitle}
      description={t.errors.pageLoad}
      action={<Button onClick={() => window.location.reload()}>{t.errors.reload}</Button>}
    />
  );
}
