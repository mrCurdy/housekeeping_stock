import { can as roleCan, type MemberLook, type Permission, type Role } from '@app/shared';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Spinner } from '@/components/ui';
import { ApiError, api, apiErrorMessage, AUTH_EXPIRED } from '@/lib/api';
import Login from '@/pages/Login';
import { useBindMemberLang, useI18n } from './I18nContext';
import { useBindMemberLook } from './ThemeContext';
import { useOptionalToast } from './ToastContext';
import { PermissionsContext } from './PermissionsContext';

/** A personal-PIN login (a team member): it adds the My day page. */
export interface SessionMember {
  id: string;
  name: string;
  /** Their own colours and language (ThemeContext / I18nContext use them while they're logged in). */
  look?: MemberLook;
}

interface Me {
  role: Role;
  member?: SessionMember;
}

interface Session extends Me {
  logout(): Promise<void>;
}

interface AuthState extends Session {
  /**
   * `can('setup')`: hide what this role may not do (the server enforces it anyway). Follows the
   * admin's role permissions from the dataset (`PermissionsContext`).
   */
  can(perm: Permission): boolean;
  /** false until the dataset (with the role permissions) has loaded: don't redirect by `can` yet. */
  ready: boolean;
}

const AuthContext = createContext<Session | null>(null);

/** Reads and removes `?key=` (the QR code's token) from the URL, so it isn't bookmarked or shared. */
function takeKey(): string | null {
  const url = new URL(window.location.href);
  const key = url.searchParams.get('key');
  if (key === null) return null;
  url.searchParams.delete('key');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  return key;
}

/**
 * Checks the session at startup (exchanging a QR `?key=` first) and shows the PIN screen until
 * there is one. The app inside (data, router) is mounted only after login. Any 401 from the API
 * (`auth:expired`) returns to the PIN screen.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [me, setMe] = useState<Me | null | undefined>(undefined); // undefined = checking
  const [notice, setNotice] = useState<string>();

  // StrictMode runs the effect twice and only the first run finds the key: both wait for its request
  const linking = useRef<Promise<unknown>>(null);

  useEffect(() => {
    let cancelled = false;
    const key = takeKey();
    if (key) linking.current = api.post('/auth/link', { token: key });
    (async () => {
      if (linking.current) {
        try {
          await linking.current;
        } catch (err) {
          if (!cancelled) {
            setNotice(
              err instanceof ApiError && err.status === 401
                ? t.auth.qrInvalid
                : apiErrorMessage(err, t),
            );
          }
        }
      }
      try {
        const res = await api.get<Me>('/auth/me');
        if (!cancelled) setMe({ role: res.role, member: res.member });
      } catch (err) {
        if (cancelled) return;
        if (!(err instanceof ApiError && err.status === 401)) setNotice(apiErrorMessage(err, t));
        setMe(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at startup
  }, []);

  useEffect(() => {
    const expired = () => {
      setNotice(undefined);
      setMe(null);
    };
    window.addEventListener(AUTH_EXPIRED, expired);
    return () => window.removeEventListener(AUTH_EXPIRED, expired);
  }, []);

  const login = useCallback(async (pin: string) => {
    const res = await api.post<{ role: Role }>('/auth/login', { pin });
    // The login reply has only the role; /auth/me also names the member of a personal PIN
    let member: SessionMember | undefined;
    try {
      member = (await api.get<Me>('/auth/me')).member;
    } catch {
      member = undefined;
    }
    setNotice(undefined);
    setMe({ role: res.role, member });
  }, []);

  const toast = useOptionalToast();

  // The cookie stays valid if the request fails: only a logout the server did shows the PIN screen
  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
      setMe(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setMe(null);
      else toast?.error(t.auth.logoutFailed, apiErrorMessage(err, t));
    }
  }, [t, toast]);

  const bindMember = useBindMemberLook();
  const bindMemberLang = useBindMemberLang();
  const member = me?.member;
  useEffect(() => {
    if (!member) {
      bindMember(null);
      bindMemberLang(null);
      return;
    }
    // Shown at once by ThemeContext / I18nContext; the answer (or the old look, on failure) re-binds them
    const save = (change: MemberLook) => {
      api
        .put<MemberLook>('/me/look', change)
        .then((look) => setMe((m) => (m?.member ? { ...m, member: { ...m.member, look } } : m)))
        .catch((err: unknown) => {
          toast?.error(t.common.notSaved, apiErrorMessage(err, t));
          setMe((m) => (m?.member ? { ...m, member: { ...m.member } } : m));
        });
    };
    bindMember({ look: member.look ?? {}, save });
    bindMemberLang({ lang: member.look?.lang, save: (lang) => save({ lang }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-bind only when the member changes
  }, [member]);

  const value = useMemo(() => (me ? { ...me, logout } : null), [me, logout]);

  if (me === undefined) {
    return (
      <div className="flex h-full items-center justify-center text-fg-muted">
        <Spinner />
      </div>
    );
  }
  if (!value) return <Login onSubmit={login} notice={notice} />;
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = use(AuthContext);
  const { rolePermissions, ready } = use(PermissionsContext);
  const value = useMemo(
    () =>
      ctx && {
        ...ctx,
        ready,
        can: (perm: Permission) => roleCan(ctx.role, perm, { rolePermissions }),
      },
    [ctx, rolePermissions, ready],
  );
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** The session's role, or null outside `<AuthProvider>` (UI kit and component tests). */
export function useRole(): Role | null {
  return use(AuthContext)?.role ?? null;
}
