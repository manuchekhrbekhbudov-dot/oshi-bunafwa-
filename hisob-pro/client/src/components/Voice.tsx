/** 🎙 Овоз: «панҷоҳ сомонӣ нон» → формаи хароҷот бо маблағ ва матн */
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Mic, Square, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useI18n } from '../i18n';
import { useQuickAdd } from './layout/QuickAdd';

type Entry = { type: 'INCOME' | 'EXPENSE'; amount: string; text: string } | null;

/** Захира (бе сервер): аввалин рақам — маблағ, боқимонда — матн */
export function parseSpoken(t: string): Entry {
  const m = t.replace(',', '.').match(/(\d+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const income = /(даромад|доход|маош|зарплат|\+)/i.test(t);
  const text = t.replace(m[0], ' ').replace(/(сомонӣ|сомони|сомон|смн|сом)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return { type: income ? 'INCOME' : 'EXPENSE', amount: m[1], text };
}

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result));
  r.onerror = rej;
  r.readAsDataURL(b);
});

export function VoiceButton({ className }: { className?: string }) {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const quick = useQuickAdd();
  const [open, setOpen] = useState(false);
  const [rec, setRec] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const mr = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stopTimer = useRef<number>();

  useEffect(() => () => { mr.current?.stream.getTracks().forEach((t) => t.stop()); window.clearTimeout(stopTimer.current); }, []);

  const finish = (raw: string, entry: Entry) => {
    setText(raw);
    if (!entry) { setErr(ru ? 'Сумма не найдена — скажите, например: «пятьдесят сомони хлеб»' : 'Маблағ ёфт нашуд — гӯед, масалан: «панҷоҳ сомонӣ нон»'); return; }
    setOpen(false);
    quick(entry.type, { amount: String(Number(entry.amount)), text: entry.text });
  };

  const startServer = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((m) => (window.MediaRecorder as typeof MediaRecorder | undefined)?.isTypeSupported?.(m)) ?? '';
    const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunks.current = [];
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setRec(false);
      const blob = new Blob(chunks.current, { type: r.mimeType || mime || 'audio/webm' });
      if (blob.size < 500) { setErr(ru ? 'Слишком коротко' : 'Хеле кӯтоҳ'); return; }
      setBusy(true);
      try {
        const res = await api.post<{ text: string; entry: Entry }>('/voice', { data: await blobToDataUrl(blob), mime: blob.type });
        finish(res.text, res.entry);
      } catch (e) {
        setErr(e instanceof ApiError ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    };
    mr.current = r;
    r.start();
    setRec(true);
    stopTimer.current = window.setTimeout(() => r.state === 'recording' && r.stop(), 15_000);
  };

  const startBrowser = () => {
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) { setErr(ru ? 'Браузер не поддерживает голос' : 'Браузер овозро дастгирӣ намекунад'); return; }
    const r = new SR();
    r.lang = 'ru-RU';
    r.interimResults = false;
    r.onresult = (e) => finish(e.results[0][0].transcript, parseSpoken(e.results[0][0].transcript));
    r.onerror = () => setErr(ru ? 'Не расслышал, попробуйте ещё раз' : 'Нашунидам, боз кӯшиш кунед');
    r.onend = () => setRec(false);
    r.start();
    setRec(true);
  };

  const start = async () => {
    setErr('');
    setText('');
    try {
      const v = await api.get<{ enabled: boolean }>('/voice').catch(() => ({ enabled: false }));
      if (v.enabled && 'MediaRecorder' in window && !!navigator.mediaDevices) await startServer();
      else startBrowser();
    } catch {
      setErr(ru ? 'Нет доступа к микрофону' : 'Ба микрофон иҷозат нест');
      setRec(false);
    }
  };
  const stop = () => {
    if (mr.current?.state === 'recording') mr.current.stop();
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); void start(); }} className={clsx('grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:text-brand-500 dark:border-white/10 dark:text-slate-300', className)} aria-label={ru ? 'Голос' : 'Овоз'} data-testid="voice-btn">
        <Mic className="h-4 w-4" />
      </button>
      {open && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-6 backdrop-blur-sm" onClick={() => { stop(); setOpen(false); }}>
          <div className="voice-card w-full max-w-xs text-center" onClick={(e) => e.stopPropagation()}>
            <button className="absolute right-3 top-3 text-white/60" onClick={() => { stop(); setOpen(false); }} aria-label="close"><X className="h-5 w-5" /></button>
            <button type="button" onClick={rec ? stop : () => void start()} className={clsx('voice-mic', rec && 'is-rec', busy && 'is-busy')} aria-label="mic" data-testid="voice-mic">
              {rec ? <Square className="h-8 w-8" /> : <Mic className="h-9 w-9" />}
            </button>
            <p className="mt-5 text-base font-bold text-white">{busy ? (ru ? 'Распознаю…' : 'Мефаҳмам…') : rec ? (ru ? 'Говорите… (нажмите, чтобы закончить)' : 'Гӯед… (барои тамом пахш кунед)') : ru ? 'Нажмите и скажите' : 'Пахш кунед ва гӯед'}</p>
            <p className="mt-1 text-xs text-white/60">{ru ? '«пятьдесят сомони хлеб» · «доход три тысячи зарплата»' : '«панҷоҳ сомонӣ нон» · «даромад се ҳазор маош»'}</p>
            {text && <p className="mt-3 rounded-xl bg-white/10 p-2 text-sm text-white">«{text}»</p>}
            {err && <p className="mt-3 text-sm font-semibold text-rose-300">{err}</p>}
          </div>
        </div>
      )}
    </>
  );
}

interface SpeechRec { lang: string; interimResults: boolean; start(): void; onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void; onerror: () => void; onend: () => void }
