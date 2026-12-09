/** 📴 Навбати офлайн: ҳангоми пайдо шудани интернет худкор мефиристад ва нишона нишон медиҳад */
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CloudOff } from 'lucide-react';
import { flushQueue, queue } from '../lib/offline';
import { useI18n } from '../i18n';
import { useToast } from './ui/Toast';

export function OfflineSync() {
  const { lang } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [n, setN] = useState(() => queue().length);
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const run = async () => {
      const sent = await flushQueue();
      setN(queue().length);
      if (sent) {
        toast(lang === 'ru' ? `📶 Отправлено записей: ${sent}` : `📶 Фиристода шуд: ${sent} сабт`);
        void qc.invalidateQueries();
      }
    };
    const onCount = (e: Event) => setN((e as CustomEvent<number>).detail);
    const on = () => { setOnline(true); void run(); };
    const off = () => setOnline(false);
    window.addEventListener('hisob-offline', onCount);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    void run();
    const id = window.setInterval(run, 30_000);
    return () => {
      window.removeEventListener('hisob-offline', onCount);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.clearInterval(id);
    };
  }, [lang, qc, toast]);
  if (!n && online) return null;
  return (
    <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-600 dark:text-amber-300" data-testid="offline-badge" title={lang === 'ru' ? 'Ожидают отправки' : 'Интизори фиристодан'}>
      <CloudOff className="h-3.5 w-3.5" />
      {n ? n : ''}
    </span>
  );
}
