import type { PinRole } from '@app/shared';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { api, PINS_CHANGED } from '@/lib/api';

/**
 * Admin only (`AppShell`): which roles still log in with their built-in PIN. Asked when the app
 * opens and after a PIN change, not on every poll.
 */
export function DefaultPinsWarning() {
  const { t } = useI18n();
  const tx = t.settings.pins;
  const [roles, setRoles] = useState<PinRole[]>([]);

  useEffect(() => {
    let latest = 0;
    const load = async () => {
      const request = ++latest;
      const res = await api.get<{ roles?: PinRole[] }>('/auth/default-pins').catch(() => null);
      if (res && request === latest) setRoles(res.roles ?? []);
    };
    void load();
    window.addEventListener(PINS_CHANGED, load);
    return () => {
      latest++;
      window.removeEventListener(PINS_CHANGED, load);
    };
  }, []);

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
