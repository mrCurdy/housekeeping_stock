import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useI18n } from '@/context/I18nContext';
import { createEngine } from '@/game/engine';
import { loadSaved } from '@/game/storage';
import { Device } from './game/Device';

/** The pocket game, open to every session (no `perm`) and never a home page. No games yet. */
export default function Game() {
  const { t } = useI18n();
  const [engine] = useState(() => createEngine([], loadSaved(), Date.now()));
  return (
    <>
      <PageHeader title={t.nav.game} />
      {/* The window minus the header (3.5rem), the page's padding and the safe areas, so nothing
          scrolls; touches don't pan, zoom, select or open a menu */}
      <div
        className="-my-4 h-[calc(100dvh-4.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] touch-none overflow-hidden select-none [-webkit-touch-callout:none]"
        onContextMenu={(e) => e.preventDefault()}
      >
        <Device engine={engine} />
      </div>
    </>
  );
}
