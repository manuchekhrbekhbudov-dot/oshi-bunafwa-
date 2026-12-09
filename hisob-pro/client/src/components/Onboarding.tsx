/** 👋 Роҳнамои корбари нав: 5 қадам (як бор нишон дода мешавад) */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../i18n';
import { useQuickAdd } from './layout/QuickAdd';

const key = (id: string) => `hisob-onboard-${id}`;

export function Onboarding() {
  const { user } = useAuth();
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const nav = useNavigate();
  const quick = useQuickAdd();
  const [step, setStep] = useState(0);
  const [show, setShow] = useState(() => {
    if (!user) return false;
    try {
      if (localStorage.getItem(key(user.id))) return false;
    } catch {
      return false;
    }
    const created = Date.parse((user as { createdAt?: string }).createdAt ?? '');
    return !Number.isFinite(created) || Date.now() - created < 7 * 86_400_000;
  });
  if (!show || !user) return null;
  const done = () => {
    try {
      localStorage.setItem(key(user.id), '1');
    } catch {
      /* холӣ */
    }
    setShow(false);
  };
  const steps = [
    { icon: '👋', title: ru ? `Добро пожаловать, ${user.name}!` : `Хуш омадед, ${user.name}!`, text: ru ? 'HISOB PRO считает ваши доходы и расходы, подсказывает, сколько можно тратить, и напоминает о важном.' : 'HISOB PRO даромад ва хароҷотро ҳисоб мекунад, мегӯяд чӣ қадар сарф кардан мумкин ва корҳои муҳимро ёдрас мекунад.', cta: ru ? 'Начать' : 'Сар кунем', go: () => setStep(1) },
    { icon: '➕', title: ru ? 'Первая запись' : 'Аввалин сабт', text: ru ? 'Нажмите большую кнопку «+» внизу или скажите в 🎙: «пятьдесят сомони хлеб».' : 'Тугмаи калони «+»-ро дар поён пахш кунед ё ба 🎙 гӯед: «панҷоҳ сомонӣ нон».', cta: ru ? 'Добавить расход' : 'Хароҷот илова кунам', go: () => { done(); quick('EXPENSE'); } },
    { icon: '🤖', title: ru ? 'Бот в Telegram' : 'Бот дар Telegram', text: ru ? 'Пишите расходы прямо в Telegram: «50 хлеб». Бот пришлёт отчёт вечером и напомнит о долгах.' : 'Хароҷотро рост дар Telegram нависед: «50 нон». Бот шом ҳисобот мефиристад ва қарзҳоро ёдрас мекунад.', cta: ru ? 'Подключить' : 'Пайваст кунам', go: () => { done(); nav('/settings'); } },
    { icon: '🔐', title: ru ? 'PIN и Face ID' : 'PIN ва Face ID', text: ru ? 'Защитите свои деньги: приложение будет спрашивать PIN при открытии.' : 'Пулҳоятонро ҳифз кунед: барнома ҳангоми кушодан PIN мепурсад.', cta: ru ? 'Поставить PIN' : 'PIN гузорам', go: () => { done(); nav('/settings'); } },
    { icon: '🎯', title: ru ? 'Мечта и цель' : 'Орзу ва ҳадаф', text: ru ? 'Запишите, что хотите купить — посчитаем, когда накопите.' : 'Нависед, ки чӣ харидан мехоҳед — ҳисоб мекунем, ки кай ҷамъ мекунед.', cta: ru ? 'Мои мечты' : 'Орзуҳоям', go: () => { done(); nav('/rozgor'); } },
  ];
  const s = steps[step];
  return (
    <div className="fixed inset-0 z-[80] grid place-items-end bg-black/55 p-4 backdrop-blur-sm sm:place-items-center" data-testid="onboarding">
      <div className="onboard-card w-full max-w-sm">
        <div className="onboard-icon">{s.icon}</div>
        <h2 className="mt-4 text-xl font-black text-white">{s.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/75">{s.text}</p>
        <div className="mt-5 flex justify-center gap-1.5">
          {steps.map((_, i) => <button key={i} onClick={() => setStep(i)} aria-label={`step ${i + 1}`} className={clsx('h-2 rounded-full transition-all', i === step ? 'w-6 bg-white' : 'w-2 bg-white/30')} />)}
        </div>
        <div className="mt-5 flex gap-2">
          <button onClick={done} className="flex-1 rounded-2xl px-4 py-3 text-sm font-semibold text-white/60" data-testid="onboard-skip">{ru ? 'Пропустить' : 'Гузаштан'}</button>
          {step > 0 && step < steps.length - 1 && <button onClick={() => setStep(step + 1)} className="flex-1 rounded-2xl bg-white/10 px-4 py-3 text-sm font-semibold text-white">{ru ? 'Дальше' : 'Баъдӣ'}</button>}
          <button onClick={s.go} className="flex-[1.4] rounded-2xl bg-white px-4 py-3 text-sm font-bold text-slate-900" data-testid="onboard-cta">{s.cta}</button>
        </div>
      </div>
    </div>
  );
}
