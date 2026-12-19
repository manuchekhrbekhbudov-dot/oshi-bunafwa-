import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BlockedScreen } from './components/BlockedScreen';
import { ProLock } from './components/ProLock';
import { Splash } from './components/ui/Cinema';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { AppLayout } from './components/layout/AppLayout';
import { LockGate } from './components/AppLock';
import { PageLoader } from './components/ui/misc';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from './pages/auth/AuthPages';
import { FaqPage, PrivacyPage, TermsPage } from './pages/InfoPages';
import { WifiOff } from 'lucide-react';
import { useI18n } from './i18n';
import { Button } from './components/ui/Button';

/** Интернет нест — маълумоти кӯҳна нишон дода намешавад (рақамҳо ҳамеша аз сервер) */
function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  // Вақте интернет баргашт — худкор идома медиҳем (ва ҳар 10 сония кӯшиш мекунем)
  useEffect(() => {
    window.addEventListener('online', onRetry);
    const id = setInterval(onRetry, 10_000);
    return () => {
      window.removeEventListener('online', onRetry);
      clearInterval(id);
    };
  }, [onRetry]);
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-amber-500/10 text-amber-500">
          <WifiOff className="h-7 w-7" />
        </div>
        <p className="text-lg font-bold">{t('offlineTitle')}</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-slate-500">{t('offlineText')}</p>
        <Button className="mt-6" onClick={onRetry}>{t('retry')}</Button>
      </div>
    </div>
  );
}

/** Саҳифаҳо: lazy + пешакӣ боргирӣ (баъд аз ворид шудан, дар вақти холӣ) */
const PAGES = {
  Dashboard: () => import('./pages/Dashboard'),
  KindPage: () => import('./pages/KindPage'),
  History: () => import('./pages/History'),
  Accounts: () => import('./pages/Accounts'),
  Plans: () => import('./pages/Plans'),
  Meds: () => import('./pages/Meds'),
  FoodAI: () => import('./pages/FoodAI'),
  AiChat: () => import('./pages/AiChat'),
  Kids: () => import('./pages/Kids'),
  Household: () => import('./pages/Household'),
  Admin: () => import('./pages/Admin'),
  Today: () => import('./pages/Today'),
  Awards: () => import('./pages/Awards'),
  CalendarPage: () => import('./pages/Calendar'),
  YearReview: () => import('./pages/YearReview'),
  Debts: () => import('./pages/Debts'),
  Reports: () => import('./pages/Reports'),
  Settings: () => import('./pages/Settings'),
  Support: () => import('./pages/Support'),
  Pricing: () => import('./pages/Pricing'),
  NotFound: () => import('./pages/NotFound'),
};

/** Ҳамаи саҳифаҳоро пешакӣ мегирем — гузариш бе экрани сиёҳ ва доираи чархзананда */
function PreloadPages() {
  useEffect(() => {
    const run = () => Object.values(PAGES).forEach((load) => void load().catch(() => undefined));
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const id = w.requestIdleCallback ? w.requestIdleCallback(run) : window.setTimeout(run, 1200);
    return () => { if (!w.requestIdleCallback) window.clearTimeout(id); };
  }, []);
  return null;
}

const Dashboard = lazy(PAGES.Dashboard);
const KindPage = lazy(PAGES.KindPage);
const History = lazy(PAGES.History);
const Accounts = lazy(PAGES.Accounts);
const Plans = lazy(PAGES.Plans);
const Meds = lazy(PAGES.Meds);
const FoodAI = lazy(PAGES.FoodAI);
const AiChat = lazy(PAGES.AiChat);
const Kids = lazy(PAGES.Kids);
const Household = lazy(PAGES.Household);
const Admin = lazy(PAGES.Admin);
const Today = lazy(PAGES.Today);
const Awards = lazy(PAGES.Awards);
const CalendarPage = lazy(PAGES.CalendarPage);
const YearReview = lazy(PAGES.YearReview);
const Debts = lazy(PAGES.Debts);
const Reports = lazy(PAGES.Reports);
const Settings = lazy(PAGES.Settings);
const Support = lazy(PAGES.Support);
const Pricing = lazy(PAGES.Pricing);
const NotFound = lazy(PAGES.NotFound);

function Protected({ children }: { children: ReactNode }) {
  const { user, loading, offline, retry } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center"><PageLoader /></div>;
  if (offline) return <OfflineScreen onRetry={retry} />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center"><PageLoader /></div>;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Splash />
      <BlockedScreen />
      <Routes>
        <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
        <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
        <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route element={<Protected><PreloadPages /><LockGate><AppLayout /></LockGate></Protected>}>
          <Route index element={<Dashboard />} />
          <Route path="income" element={<KindPage key="inc" kind="INCOME" />} />
          <Route path="expenses" element={<KindPage key="exp" kind="EXPENSE" />} />
          <Route path="history" element={<History />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="debts" element={<Debts />} />
          <Route path="plans" element={<Plans />} />
          <Route path="meds" element={<Meds />} />
          <Route path="food" element={<ProLock><FoodAI /></ProLock>} />
          <Route path="ai" element={<ProLock><AiChat /></ProLock>} />
          <Route path="kids" element={<ProLock><Kids /></ProLock>} />
          <Route path="rozgor" element={<Household />} />
          <Route path="admin" element={<Admin />} />
          <Route path="today" element={<Today />} />
          <Route path="awards" element={<Awards />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="year" element={<YearReview />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="support" element={<Support />} />
          <Route path="pricing" element={<Pricing />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
