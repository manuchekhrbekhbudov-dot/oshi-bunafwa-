import { Suspense, useEffect, useRef, useState } from 'react';
import { avatarOf } from '../../lib/avatars';
import { VoiceButton } from '../Voice';
import { OfflineSync } from '../OfflineSync';
import { Onboarding } from '../Onboarding';
import { NoticeCenter } from '../NoticeCenter';
import { ProGate } from '../ProGate';
import { useBilling } from '../ProLock';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  HandCoins,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Settings,
  Smartphone,
  Sun,
  Wallet,
  X, Target, Pill, Trophy, CalendarDays, Salad, Bot, Baby, Home, Crown, RotateCw, MessageCircle } from 'lucide-react';
import { useInstall } from '../../lib/pwa';
import { Logo } from './Logo';
import { useI18n } from '../../i18n';
import { useTheme } from '../../hooks/useTheme';
import { useAuth } from '../../hooks/useAuth';
import { QuickAddProvider, useQuickAdd } from './QuickAdd';
import { Aurora, useScrollReveal } from '../ui/Cinema';
import type { DictKey } from '../../i18n/dict';

const NAV: { section: DictKey; items: { to: string; key: DictKey; icon: typeof LayoutDashboard }[] }[] = [
  { section: 'nav_main', items: [{ to: '/', key: 'nav_dashboard', icon: LayoutDashboard }, { to: '/today', key: 'nav_today', icon: Sun }, { to: '/ai', key: 'nav_ai', icon: Bot }] },
  {
    section: 'nav_finance',
    items: [
      { to: '/income', key: 'nav_income', icon: ArrowDownLeft },
      { to: '/expenses', key: 'nav_expenses', icon: ArrowUpRight },
      { to: '/accounts', key: 'nav_accounts', icon: Wallet },
      { to: '/debts', key: 'nav_debts', icon: HandCoins },
      { to: '/kids', key: 'nav_kids', icon: Baby },
      { to: '/rozgor', key: 'nav_rozgor', icon: Home },
      { to: '/plans', key: 'nav_plans', icon: Target },
      { to: '/meds', key: 'nav_meds', icon: Pill },
      { to: '/food', key: 'nav_food', icon: Salad },
      { to: '/awards', key: 'nav_awards', icon: Trophy },
    ],
  },
  {
    section: 'nav_analytics',
    items: [
      { to: '/history', key: 'nav_history', icon: History },
      { to: '/calendar', key: 'nav_calendar', icon: CalendarDays },
      { to: '/reports', key: 'nav_reports', icon: BarChart3 },
      { to: '/settings', key: 'nav_settings', icon: Settings },
      { to: '/support', key: 'nav_support', icon: MessageCircle },
    ],
  },
];

const PRO_PATHS = new Set(['/ai', '/kids', '/food', '/rozgor']);

function SidebarContent({ onNavigate, mobile }: { onNavigate?: () => void; mobile?: boolean }) {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  // 👑 «Тарифҳо» дар меню — танҳо вақте ки соҳиб тарифҳоро фаъол кардааст
  const billing = useBilling();
  const billingOn = !!billing?.enabled;
  const locked = billingOn && !billing?.pro; // 👑 нишон дар қисмҳои Pro
  return (
    // Дар телефон тамоми меню як scroll-и ҳамвор дорад (на scroll дар дохили scroll)
    <div
      className={clsx(
        'flex flex-col',
        mobile ? 'h-full overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] [-webkit-overflow-scrolling:touch] [touch-action:pan-y]' : 'h-full',
      )}
    >
      <div className="px-5 pb-2 pt-6">
        <Logo />
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{t('appSlogan')}</p>
      </div>
      <nav className={clsx('space-y-6 px-3 py-4', mobile ? 'flex-none' : 'scrollbar-thin flex-1 overflow-y-auto')}>
        {(user?.isOwner ? [...NAV, { section: 'nav_admin' as DictKey, items: [{ to: '/admin', key: 'nav_admin' as DictKey, icon: Crown }] }] : NAV)
          .map((g) => (billingOn && g.section === 'nav_analytics' ? { ...g, items: [...g.items, { to: '/pricing', key: 'nav_pricing' as DictKey, icon: Crown }] } : g))
          .map((g) => (
          <div key={g.section}>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              {t(g.section)}
            </p>
            <div className="space-y-1">
              {g.items.map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  end={i.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    clsx(
                      'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                      isActive
                        ? 'bg-gradient-to-r from-brand-600/90 to-blue-600/80 text-white shadow-glow'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white',
                    )
                  }
                >
                  <i.icon className="h-[18px] w-[18px] shrink-0" />
                  {t(i.key)}
                  {locked && PRO_PATHS.has(i.to) && <span className="ml-auto text-xs" title="Ganj Pro">👑</span>}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <InstallNavLink onNavigate={onNavigate} />
      <div className="border-t border-slate-200/70 p-3 dark:border-white/[0.06]">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <NavLink to="/settings#profile" onClick={onNavigate} className="avatar-emoji grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl" title={t('profile')} data-testid="me-avatar">
            {avatarOf(user)}
          </NavLink>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="truncate text-[11px] text-slate-500">{user?.email ?? user?.phone}</p>
          </div>
          <button
            onClick={logout}
            title={t('logout')}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** «📲 Барнома дар телефон» — то насб нашудааст */
function InstallNavLink({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  const inst = useInstall();
  if (inst.standalone) return null;
  return (
    <div className="px-3 pb-2">
      <NavLink
        to="/settings#app"
        onClick={onNavigate}
        className="flex items-center gap-3 rounded-xl border border-dashed border-brand-500/40 px-3 py-2.5 text-sm font-medium text-brand-600 transition hover:bg-brand-500/10 dark:text-brand-300"
      >
        <Smartphone className="h-[18px] w-[18px]" />
        {t('appTitle')}
      </NavLink>
    </div>
  );
}

function QuickAddButton() {
  const { t } = useI18n();
  const open = useQuickAdd();
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setShow(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const items = [
    { k: 'INCOME' as const, label: t('quickIncome'), icon: ArrowDownLeft, c: 'text-emerald-500 bg-emerald-500/10' },
    { k: 'EXPENSE' as const, label: t('quickExpense'), icon: ArrowUpRight, c: 'text-rose-500 bg-rose-500/10' },
    { k: 'TRANSFER' as const, label: t('quickTransfer'), icon: ArrowLeftRight, c: 'text-blue-500 bg-blue-500/10' },
  ];
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setShow((s) => !s)}
        className="flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-blue-600 px-3 text-sm font-semibold text-white shadow-glow transition hover:brightness-110 sm:px-4"
      >
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">{t('add')}</span>
        <ChevronDown className="hidden h-3.5 w-3.5 opacity-70 sm:block" />
      </button>
      {show && (
        <div className="glass absolute right-0 top-12 z-40 w-52 animate-scale-in rounded-2xl p-1.5 shadow-2xl">
          {items.map((i) => (
            <button
              key={i.k}
              onClick={() => {
                setShow(false);
                open(i.k);
              }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <span className={clsx('grid h-8 w-8 place-items-center rounded-lg', i.c)}>
                <i.icon className="h-4 w-4" />
              </span>
              {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** 🔄 Навсозии сайт: версияи навро аз сервер мегирад ва саҳифаро аз нав бор мекунад
 *  (дар барномаи телефон (PWA) «кашидан барои навсозӣ» нест — бинобар ин ин тугма) */
function RefreshButton() {
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // агар версияи нави сайт бошад — service worker онро мегирад (то 2 с интизор)
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
      await Promise.race([reg?.update(), new Promise((r) => setTimeout(r, 2000))]).catch(() => undefined);
    } finally {
      window.location.reload();
    }
  };
  return (
    <button
      onClick={() => void refresh()}
      className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:text-brand-500 active:scale-95 dark:border-white/10 dark:text-slate-300"
      aria-label={lang === 'ru' ? 'Обновить' : 'Навсозӣ'}
      title={lang === 'ru' ? 'Обновить' : 'Навсозӣ'}
      data-testid="refresh"
    >
      <RotateCw className={clsx('h-4 w-4', busy && 'animate-spin')} />
    </button>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { lang, t } = useI18n();
  const { changeLanguage: setLang } = useAuth();
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const current = NAV.flatMap((g) => g.items).find((i) => (i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to)));
  return (
    <header className="app-header glass sticky top-0 z-30 border-x-0 border-t-0 pt-[env(safe-area-inset-top)]">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button onClick={onMenu} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-white/10 lg:hidden" aria-label="menu">
          <Menu className="h-5 w-5" />
        </button>
        <div className="lg:hidden">
          <Logo compact />
        </div>
        <p className="hidden text-sm font-semibold text-slate-500 dark:text-slate-400 lg:block">
          {current ? t(current.key) : ''}
        </p>
        <div className="ml-auto flex items-center gap-2">
          <RefreshButton />
          <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold dark:bg-white/[0.05]">
            {(['tg', 'ru'] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={clsx(
                  'rounded-lg px-2 py-1 uppercase transition',
                  lang === l ? 'seg-on text-white' : 'text-slate-500',
                )}
              >
                {l === 'tg' ? 'ТҶ' : 'РУ'}
              </button>
            ))}
          </div>
          <OfflineSync />
          <VoiceButton />
          <button
            onClick={toggle}
            className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:text-brand-500 dark:border-white/10 dark:text-slate-300"
            aria-label="theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {/* Дар телефон тугмаи калони ➕ дар поён аст */}
          <div className="hidden lg:block">
            <QuickAddButton />
          </div>
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const items = [
    { to: '/', key: 'navs_home' as const, icon: LayoutDashboard },
    { to: '/today', key: 'navs_today' as const, icon: Sun },
    { to: '/expenses', key: 'navs_expenses' as const, icon: ArrowUpRight },
    { to: '/history', key: 'navs_history' as const, icon: History },
    { to: '/reports', key: 'navs_reports' as const, icon: BarChart3 },
  ];
  const active = items.findIndex((i) => (i.to === '/' ? pathname === '/' : pathname.startsWith(i.to)));
  // 👆 Ангуштро кашед — «ҳаб» фавран аз паи ангушт меравад (бе re-render: мустақим ба DOM); раҳо — ба тугма
  const navigate = useNavigate();
  const ref = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const st = useRef<{ startX: number; moved: boolean; left: number; w: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState(-1);
  const lastIdx = useRef(-1);
  const restPill = () => `translateX(${Math.max(active, 0) * 100}%)`;
  const idxOf = (x: number, s0 = st.current!) => Math.max(0, Math.min(items.length - 1, Math.floor((x - 6) / s0.w)));
  const place = (x: number) => {
    const s0 = st.current!;
    const left = Math.max(6, Math.min(s0.width - 6 - s0.w, x - s0.w / 2));
    if (pill.current) pill.current.style.transform = `translate3d(${left - 6}px,0,0) scale(1.08, 1.2)`;
  };
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const r = ref.current!.getBoundingClientRect();
    st.current = { startX: e.clientX - r.left, moved: false, left: r.left, w: (r.width - 12) / items.length, width: r.width };
    lastIdx.current = idxOf(e.clientX - r.left, st.current);
  };
  const onMove = (e: React.PointerEvent) => {
    const s0 = st.current;
    if (!s0) return;
    const x = e.clientX - s0.left;
    if (!s0.moved && Math.abs(x - s0.startX) > 6) {
      s0.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      setDragging(true);
      setHover(lastIdx.current);
    }
    if (!s0.moved) return;
    place(x);
    const idx = idxOf(x);
    if (idx !== lastIdx.current) {
      lastIdx.current = idx;
      setHover(idx);
      navigator.vibrate?.(5);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const s0 = st.current;
    st.current = null;
    if (!s0) return;
    if (s0.moved) {
      const to = items[idxOf(e.clientX - s0.left, s0)].to;
      setDragging(false);
      if (pill.current) pill.current.style.transform = '';
      navigate(to);
    }
  };
  return (
    // Шиша бо ранги сайт; «ҳаб»-и бунафш → кабуд, ки аз паи ангушт меравад
    <nav
      ref={ref}
      className={clsx('dock dock-ig fixed inset-x-3 z-30 grid grid-cols-5 lg:hidden', dragging && 'is-pressed')}
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 10px)' }}
      aria-label="Menu"
      data-testid="dock"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => { st.current = null; setDragging(false); if (pill.current) pill.current.style.transform = ''; }}
      onClickCapture={(e) => { if (dragging) e.preventDefault(); }}
    >
      <span ref={pill} className="dock-ig-pill" aria-hidden style={{ transform: dragging ? undefined : restPill(), opacity: active < 0 && !dragging ? 0 : 1 }} />
      {items.map((i, n) => (
        <NavLink key={i.to} to={i.to} end={i.to === '/'} draggable={false} className={clsx('dock-item dock-ig-item', (dragging ? n === hover : n === active) && 'is-active')} aria-label={t(i.key)} title={t(i.key)}>
          <i.icon className="dock-ig-icon" strokeWidth={n === active ? 2.6 : 2} />
          <span className="dock-ig-label">{t(i.key)}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/** Тугмаи калони ➕ дар телефон (бо як даст): Даромад / Хароҷот / Интиқол */
function MobileFab() {
  const { t } = useI18n();
  const open = useQuickAdd();
  const [show, setShow] = useState(false);
  const items = [
    { k: 'INCOME' as const, label: t('quickIncome'), icon: ArrowDownLeft, c: 'bg-emerald-500' },
    { k: 'EXPENSE' as const, label: t('quickExpense'), icon: ArrowUpRight, c: 'bg-rose-500' },
    { k: 'TRANSFER' as const, label: t('quickTransfer'), icon: ArrowLeftRight, c: 'bg-blue-500' },
  ];
  return (
    <div className="lg:hidden">
      {show && <div className="fixed inset-0 z-30 animate-fade-in bg-black/40 backdrop-blur-[2px]" onClick={() => setShow(false)} />}
      <div className="fixed right-4 z-40 flex flex-col items-end gap-3" style={{ bottom: 'calc(6.1rem + env(safe-area-inset-bottom))' }}>
        {show &&
          items.map((i, idx) => (
            <button
              key={i.k}
              onClick={() => {
                setShow(false);
                open(i.k);
              }}
              className="flex animate-fade-up items-center gap-3"
              style={{ animationDelay: `${(items.length - idx) * 40}ms` }}
            >
              <span className="rounded-xl bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-lg dark:bg-ink-800 dark:text-slate-100">
                {i.label}
              </span>
              <span className={clsx('grid h-12 w-12 place-items-center rounded-full text-white shadow-lg', i.c)}>
                <i.icon className="h-5 w-5" />
              </span>
            </button>
          ))}
        <button
          onClick={() => setShow((v) => !v)}
          aria-label={t('fabAdd')}
          className="fab-pulse fab-wow grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-violet-600 via-fuchsia-600 to-blue-600 text-white shadow-glow transition active:scale-90"
        >
          <Plus className={clsx('h-6 w-6 transition-transform duration-200', show && 'rotate-45')} />
        </button>
      </div>
    </div>
  );
}

export function AppLayout() {
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();
  useEffect(() => setDrawer(false), [location.pathname]);
  // Вақте меню кушода аст, саҳифаи паси он scroll намешавад
  useEffect(() => {
    if (!drawer) return;
    const html = document.documentElement;
    const prev = [html.style.overflow, document.body.style.overflow];
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prev[0];
      document.body.style.overflow = prev[1];
    };
  }, [drawer]);
  // Саҳифаи нав ҳамеша аз боло кушода мешавад (на аз ҷое, ки саҳифаи қаблӣ scroll шуда буд)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const mainRef = useRef<HTMLElement>(null);
  useScrollReveal(mainRef, location.pathname);
  return (
    <QuickAddProvider>
      <div className="min-h-screen lg:pl-72">
        <Aurora />
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 border-r border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-white/[0.06] dark:bg-ink-900/60 lg:block">
          <SidebarContent />
        </aside>
        {drawer && (
          <div className="fixed inset-x-0 top-0 z-50 h-[100dvh] lg:hidden" data-testid="drawer">
            <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-sm" onClick={() => setDrawer(false)} onTouchMove={(e) => e.preventDefault()} />
            <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-slide-in flex-col bg-white pt-[env(safe-area-inset-top)] shadow-2xl dark:bg-ink-900">
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-[calc(env(safe-area-inset-top)+1.25rem)] z-10 rounded-lg p-2 text-slate-400" aria-label="close">
                <X className="h-5 w-5" />
              </button>
              <SidebarContent mobile onNavigate={() => setDrawer(false)} />
            </aside>
          </div>
        )}
        <Topbar onMenu={() => setDrawer(true)} />
        <main ref={mainRef} className="mx-auto max-w-[1400px] px-4 pb-40 pt-6 sm:px-6 lg:px-8 lg:pb-12">
          {/* 🎬 ҳар саҳифа бо ҳамворӣ пайдо мешавад */}
          <NoticeCenter />
          <ProGate />
          <div key={location.pathname} className="page-enter">
            {/* Ҳангоми боргирии саҳифа сарлавҳа ва меню мемонанд — танҳо скелет */}
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
        <Onboarding />
        <MobileFab />
        <BottomNav />
      </div>
    </QuickAddProvider>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-8 w-48 animate-pulse rounded-xl bg-slate-200/70 dark:bg-white/[0.06]" />
      <div className="h-28 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-white/[0.06]" />
      <div className="h-48 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-white/[0.06]" />
    </div>
  );
}
