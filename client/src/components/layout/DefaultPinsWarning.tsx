import type { PinRole } from '@app/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { POLL_MS } from '@/context/StockContext';
import { api, PINS_CHANGED } from '@/lib/api';

/**
 * Admin only (`AppShell`): which roles still log in with their built-in PIN. Asked when the app
 * opens and after a PIN change; only while it warns also every `POLL_MS` and on window focus.
 */
export function DefaultPinsWarning() {
  const { t } = useI18n();
  const tx = t.settings.pins;
  const [roles, setRoles] = useState<PinRole[]>([]);

  const shown = roles.length > 0;
  /** Only the newest answer counts */
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    const res = await api.get<{ roles?: PinRole[] }>('/auth/default-pins').catch(() => null);
    if (res && request === latest.current) setRoles(res.roles ?? []);
  }, []);

  useEffect(() => {
    void load();
    window.addEventListener(PINS_CHANGED, load);
    return () => window.removeEventListener(PINS_CHANGED, load);
  }, [load]);

  // The PIN may be changed on another device: while the warning is up, keep checking (#244)
  useEffect(() => {
    if (!shown) return;
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(refresh, POLL_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [shown, load]);

  if (!roles.length) return null;
  return (
    <Alert tone="warning" title={tx.defaults} className="mb-4">
      <p>{roles.map((role) => tx.label[role]).join(', ')}</p>
      <Link to="/settings" className="focus-ring rounded-sm font-medium text-primary underline">
        {tx.change}
      </Link>
    </Alert>
  );
}
