import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';

/** Баннери «Сол дар як нигоҳ» дар Асосӣ (декабр ва январ) */
export function YearBanner() {
  const { lang } = useI18n();
  const nav = useNavigate();
  const now = new Date();
  const m = now.getMonth();
  if (m !== 11 && m !== 0) return null;
  const year = m === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const ru = lang === 'ru';
  return (
    <button type="button" onClick={() => nav(`/year?year=${year}`)} data-testid="year-banner"
      className="group relative w-full overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-fuchsia-600 to-amber-500 p-5 text-left text-white shadow-lg shadow-fuchsia-500/25 transition active:scale-[.98]">
      <span className="shine absolute inset-0" />
      <div className="relative flex items-center gap-4">
        <div className="yr-float text-5xl">🎆</div>
        <div className="min-w-0 flex-1">
          <div className="text-xl font-black">{ru ? `${year} год одним взглядом` : `Соли ${year} дар як нигоҳ`}</div>
          <div className="text-sm text-white/85">{ru ? 'Твои итоги года — как в сторис' : 'Натиҷаҳои солат — мисли сторис'}</div>
        </div>
        <div className="grid h-11 w-11 place-items-center rounded-full bg-white/20 text-lg font-bold transition group-hover:scale-110 group-hover:bg-white/30">▶</div>
      </div>
    </button>
  );
}
