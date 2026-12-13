import { getRef } from '../lib/referral';
import { createContext, useCallback, useContext, useEffect, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setUnauthorizedHandler } from '../lib/api';
import { markUnlocked } from '../lib/lock';
import type { User } from '../lib/types';
import { useI18n } from '../i18n';

interface AuthCtx {
  user: User | null;
  loading: boolean;
  /** Сервер дастрас нест (интернет нест) — на "баромадан" */
  offline: boolean;
  retry: () => void;
  login: (login: string, password: string) => Promise<void>;
  restore: (login: string, password: string) => Promise<void>;
  /** Воридшавӣ бе гузариши фаврӣ: аввал ✓ нишон дода мешавад, баъд commit() */
  loginDeferred: (login: string, password: string) => Promise<() => void>;
  /** Забонро иваз мекунад ва дар ҳисоб ҳам сабт мекунад (то пас аз навсозӣ барнагардад) */
  changeLanguage: (l: 'tg' | 'ru') => void;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthCtx | null>(null);
const ME = ['me'];

/**
 * Telegram Mini App: Telegram маълумоти имзошударо дар #tgWebAppData медиҳад.
 * Онро як бор нигоҳ медорем ва аз URL тоза мекунем (то дар таърих намонад).
 */
const TG_KEY = 'hisob-tg-init';
function captureTelegramInit(): string | null {
  try {
    const hash = window.location.hash.slice(1);
    const raw = new URLSearchParams(hash).get('tgWebAppData');
    if (raw) {
      sessionStorage.setItem(TG_KEY, raw);
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    return sessionStorage.getItem(TG_KEY);
  } catch {
    return null;
  }
}
if (typeof window !== 'undefined') captureTelegramInit();
const tgInitNow = () => { try { return sessionStorage.getItem(TG_KEY); } catch { return null; } };

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { setLang, lang } = useI18n();
  const me = useQuery({
    queryKey: ME,
    queryFn: async () => {
      try {
        return (await api.get<{ user: User }>('/auth/me')).user;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          // Дар дохили Telegram — вуруди худкор бе парол
          const tgInit = tgInitNow();
          if (tgInit) {
            try {
              return (await api.post<{ user: User }>('/auth/telegram-webapp', { initData: tgInit })).user;
            } catch {
              try { sessionStorage.removeItem(TG_KEY); } catch { /* ignore */ }
            }
          }
          return null;
        }
        throw e;
      }
    },
    staleTime: Infinity,
    retry: false,
  });

  // Маълумоти корбари қаблиро тоза мекунем, вале query-и 'me'-ро нигоҳ медорем (observer пайваст мемонад)
  const resetData = useCallback(() => qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' }), [qc]);

  const setUser = useCallback(
    (u: User | null) => {
      qc.setQueryData(ME, u);
      if (u && u.language !== lang) setLang(u.language);
    },
    [qc, lang, setLang],
  );

  const changeLanguage = useCallback(
    (l: 'tg' | 'ru') => {
      setLang(l);
      const cur = qc.getQueryData<User | null>(ME);
      if (!cur || cur.language === l) return;
      qc.setQueryData(ME, { ...cur, language: l }); // фавран — то эффекти поён забонро барнагардонад
      void api.patch<{ user: User }>('/auth/profile', { language: l }).then(
        (r) => qc.setQueryData(ME, r.user),
        () => undefined,
      );
    },
    [qc, setLang],
  );

  useEffect(() => {
    if (me.data && me.data.language !== lang) setLang(me.data.language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.data?.language]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      qc.setQueryData(ME, null);
      resetData();
    });
  }, [qc, resetData]);

  const refetchMe = me.refetch;
  const retry = useCallback(() => {
    void refetchMe();
  }, [refetchMe]);

  const login = async (loginId: string, password: string) => {
    const r = await api.post<{ user: User }>('/auth/login', { login: loginId, password });
    markUnlocked();
    resetData();
    setUser(r.user);
  };
  const loginDeferred = async (loginId: string, password: string) => {
    const r = await api.post<{ user: User }>('/auth/login', { login: loginId, password });
    return () => {
      markUnlocked();
      resetData();
      setUser(r.user);
    };
  };
  const restore = async (loginId: string, password: string) => {
    const r = await api.post<{ user: User }>('/auth/restore', { login: loginId, password });
    markUnlocked();
    resetData();
    setUser(r.user);
  };
  const register = async (name: string, email: string, password: string) => {
    const r = await api.post<{ user: User }>('/auth/register', { name, email, password, language: lang, ref: getRef() });
    markUnlocked();
    resetData();
    setUser(r.user);
  };
  const logout = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    // баъди баромадан дар Telegram дубора худкор ворид нашавад
    try { sessionStorage.removeItem(TG_KEY); } catch { /* ignore */ }
    qc.setQueryData(ME, null);
    resetData();
  };

  return (
    <Ctx.Provider
      value={{
        user: me.data ?? null,
        loading: me.isLoading,
        offline: me.data === undefined && me.error instanceof ApiError && me.error.status === 0,
        retry,
        login,
        restore,
        loginDeferred,
        changeLanguage,
        register,
        logout,
        setUser: (u) => setUser(u),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('AuthProvider missing');
  return c;
}
