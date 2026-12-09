/**
 * 🥗 AI-и саломатӣ — «Ин хӯрок / ранги маснуӣ зарар дорад?»
 * Савол нависед ё сурати таркиби маҳсулотро фиристед → AI мегӯяд: бехатар, эҳтиёт ё хатарнок.
 */
import { useRef, useState, type FormEvent } from 'react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { Camera, ImagePlus, Loader2, Send, Sparkles, Stethoscope, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { compressImage } from '../lib/image';
import { useI18n } from '../i18n';
import { Card, PageHeader } from '../components/ui/misc';
import { Button } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { FoodDiaryCard } from '../components/FoodDiary';

type Verdict = 'safe' | 'caution' | 'danger' | 'info';
interface FoodCheck {
  verdict: Verdict;
  title: string;
  summary: string;
  items: { name: string; code: string | null; risk: 'low' | 'medium' | 'high'; why: string }[];
  advice: string[];
  see_doctor: boolean;
  calories?: number | null;
}
interface Entry { id: number; q: string; photo: string | null; r: FoodCheck }

const L = {
  tg: {
    title: 'AI-и саломатӣ',
    sub: 'Шом AI мепурсад, ки чӣ хӯрдед, ва зарарнокро мегӯяд',
    ph: 'Масалан: ранги маснуӣ дар конфет зарар дорад?',
    ask: 'Пурсидан',
    photo: 'Сурат (таркиб ё табақ)',
    thinking: 'AI месанҷад…',
    off: 'AI ҳоло фаъол нест — дар Render калиди ANTHROPIC_API_KEY лозим аст.',
    tips: ['Як табақ палов чанд калория?', 'Ранги маснуӣ зарар дорад?', 'Энергетик барои наврасон', 'Чипс ва колa', 'E621 чист?', 'Колбаса ҳар рӯз'],
    advice: 'Маслиҳат',
    doctor: 'Ба духтур муроҷиат кунед',
    note: 'Маслиҳати AI ҷои духтурро намегирад.',
    verdict: { safe: 'Бехатар', caution: 'Эҳтиёт шавед', danger: 'Хатарнок', info: 'Маълумот' },
    risk: { low: 'кам', medium: 'миёна', high: 'баланд' },
    empty: 'Савол нависед ё сурати этикеткаро гиред — AI фавран ҷавоб медиҳад.',
    askTitle: 'Дар бораи ягон хӯрок пурсед ё сурати табақро гиред (калория)',
    kcal: 'ккал',
  },
  ru: {
    title: 'AI-здоровье',
    sub: 'Вечером AI спросит, что вы ели, и подскажет, что вредно',
    ph: 'Например: вредны ли искусственные красители в конфетах?',
    ask: 'Спросить',
    photo: 'Фото (состав или тарелка)',
    thinking: 'AI проверяет…',
    off: 'AI пока не включён — нужен ключ ANTHROPIC_API_KEY в Render.',
    tips: ['Сколько калорий в тарелке плова?', 'Вредны ли красители?', 'Энергетики для подростков', 'Чипсы и кола', 'Что такое E621?', 'Колбаса каждый день'],
    advice: 'Совет',
    doctor: 'Обратитесь к врачу',
    note: 'AI-подсказка не заменяет врача.',
    verdict: { safe: 'Безопасно', caution: 'Осторожно', danger: 'Вредно', info: 'Информация' },
    risk: { low: 'низкий', medium: 'средний', high: 'высокий' },
    empty: 'Напишите вопрос или сфотографируйте этикетку — AI ответит сразу.',
    askTitle: 'Спросите про любую еду или сфотографируйте тарелку (калории)',
    kcal: 'ккал',
  },
};

const V: Record<Verdict, { emoji: string; cls: string }> = {
  safe: { emoji: '✅', cls: 'food-safe' },
  caution: { emoji: '⚠️', cls: 'food-caution' },
  danger: { emoji: '⛔', cls: 'food-danger' },
  info: { emoji: '💡', cls: 'food-info' },
};
const RISK_DOT = { low: 'bg-emerald-500', medium: 'bg-amber-500', high: 'bg-rose-500' } as const;

export default function FoodAIPage() {
  const { lang } = useI18n();
  const l = L[lang];
  const toast = useToast();
  const enabled = useQuery({ queryKey: ['food-enabled'], queryFn: () => api.get<{ enabled: boolean }>('/food'), staleTime: 10 * 60_000 });
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<Entry[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const ask = async (q: string, img: string | null) => {
    if ((!q.trim() && !img) || busy) return;
    setBusy(true);
    try {
      const r = await api.post<FoodCheck>('/food/check', { text: q.trim() || undefined, data: img ?? undefined });
      setList((s) => [{ id: Date.now(), q: q.trim(), photo: img, r }, ...s].slice(0, 10));
      setText('');
      setPhoto(null);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text, photo);
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setPhoto(await compressImage(f, 1600, 0.85));
    } catch (e) {
      toast(String(e), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={l.title} subtitle={l.sub} />

      <div className="mb-5">
        <FoodDiaryCard enabled={!!enabled.data?.enabled} />
      </div>
      <p className="mb-2 px-1 text-sm font-bold">🥗 {l.askTitle}</p>

      <Card className="food-ask p-4 sm:p-5">
        {enabled.data && !enabled.data.enabled && <p className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-600 dark:text-amber-300">{l.off}</p>}
        <form onSubmit={submit} className="space-y-3">
          <textarea
            data-testid="food-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void ask(text, photo);
              }
            }}
            maxLength={1000}
            rows={3}
            placeholder={l.ph}
            className="input min-h-[88px] w-full resize-none"
          />
          {photo && (
            <div className="relative inline-block">
              <img src={photo} alt="" className="h-28 rounded-xl object-cover shadow-lg" />
              <button type="button" onClick={() => setPhoto(null)} className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-rose-500 text-white shadow" aria-label="remove">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} data-testid="food-photo" type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
            <Button type="button" variant="secondary" icon={photo ? <ImagePlus className="h-4 w-4" /> : <Camera className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
              {l.photo}
            </Button>
            <Button type="submit" className="ml-auto" loading={busy} disabled={!text.trim() && !photo} icon={<Send className="h-4 w-4" />} data-testid="food-ask">
              {l.ask}
            </Button>
          </div>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {l.tips.map((tip) => (
            <button key={tip} type="button" onClick={() => void ask(tip, null)} disabled={busy} className="food-chip">
              <Sparkles className="h-3.5 w-3.5" /> {tip}
            </button>
          ))}
        </div>
      </Card>

      <div className="mt-5 space-y-4">
        {busy && (
          <Card className="flex items-center gap-3 p-5 text-sm font-semibold">
            <Loader2 className="h-5 w-5 animate-spin text-fuchsia-500" /> {l.thinking}
          </Card>
        )}
        {!busy && !list.length && <p className="px-2 text-center text-sm text-slate-500">{l.empty}</p>}
        {list.map((e) => (
          <Result key={e.id} e={e} l={l} />
        ))}
      </div>
    </div>
  );
}

function Result({ e, l }: { e: Entry; l: (typeof L)['tg'] }) {
  const v = V[e.r.verdict];
  return (
    <Card className={clsx('food-result animate-fade-up overflow-hidden', v.cls)}>
      <div className="food-head flex items-center gap-3 px-5 py-4" data-testid="food-verdict" data-verdict={e.r.verdict}>
        <span className="food-emoji">{v.emoji}</span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">{l.verdict[e.r.verdict]}</p>
          <h3 className="text-lg font-extrabold leading-tight">{e.r.title}</h3>
        </div>
        {e.photo && <img src={e.photo} alt="" className="ml-auto h-12 w-12 shrink-0 rounded-lg object-cover ring-2 ring-white/40" />}
      </div>
      <div className="space-y-4 p-5">
        {e.q && <p className="text-xs text-slate-500">❓ {e.q}</p>}
        {e.r.calories ? <p className="kcal-badge" data-testid="kcal">🔥 ~{e.r.calories} {l.kcal}</p> : null}
        <p className="text-sm leading-relaxed">{e.r.summary}</p>
        {e.r.items.length > 0 && (
          <ul className="space-y-2">
            {e.r.items.map((i, k) => (
              <li key={k} className="flex gap-3 rounded-xl bg-slate-500/[0.06] p-3 dark:bg-white/[0.04]">
                <span className={clsx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full shadow-[0_0_8px_currentColor]', RISK_DOT[i.risk])} />
                <div className="min-w-0 text-sm">
                  <p className="font-bold">
                    {i.name} {i.code && <span className="ml-1 rounded-md bg-slate-500/10 px-1.5 py-0.5 text-[11px] font-semibold">{i.code}</span>}
                    <span className="ml-2 text-[11px] font-medium text-slate-500">· {l.risk[i.risk]}</span>
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{i.why}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {e.r.advice.length > 0 && (
          <div className="rounded-xl bg-gradient-to-br from-emerald-500/10 to-teal-500/5 p-3 text-sm">
            <p className="mb-1 font-bold">💬 {l.advice}</p>
            <ul className="list-disc space-y-1 pl-5">
              {e.r.advice.map((a, k) => <li key={k}>{a}</li>)}
            </ul>
          </div>
        )}
        {e.r.see_doctor && (
          <p className="flex items-center gap-2 rounded-xl bg-rose-500/10 p-3 text-sm font-semibold text-rose-600 dark:text-rose-300">
            <Stethoscope className="h-4 w-4" /> {l.doctor}
          </p>
        )}
        <p className="text-[11px] text-slate-400">{l.note}</p>
      </div>
    </Card>
  );
}
