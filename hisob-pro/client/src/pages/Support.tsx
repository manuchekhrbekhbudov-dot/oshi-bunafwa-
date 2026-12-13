/** 💬 Дастгирӣ — чат бо соҳиби Ganj */
import { useI18n } from '../i18n';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Card, PageHeader } from '../components/ui/misc';
import { ChatThread } from '../components/ChatThread';
import { OwnerContact } from './InfoPages';

export default function SupportPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  const [sp] = useSearchParams();
  const initial = sp.get('text') ?? '';
  const bill = useQuery({ queryKey: ['billing'], queryFn: () => api.get<{ enabled: boolean; payInfo: string }>('/billing'), staleTime: 60_000 });
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={ru ? '💬 Поддержка' : '💬 Дастгирӣ'} subtitle={ru ? 'Вопрос, идея или проблема — напишите, ответим здесь и в Telegram' : 'Савол, фикр ё мушкил — нависед, ҷавоб дар ҳамин ҷо ва дар Telegram меояд'} />
      {initial && bill.data?.enabled && (
        <Card className="border border-amber-400/40 p-4 text-sm" >
          <p className="font-black">💳 {ru ? 'Оплата Ganj Pro' : 'Пардохти Ganj Pro'}</p>
          <p className="mt-1">{ru ? '1) Переведите сумму:' : '1) Маблағро гузаронед:'} <b data-testid="pay-info">{bill.data.payInfo || (ru ? 'реквизиты пришлём в ответ' : 'рақами кортро дар ҷавоб мефиристем')}</b></p>
          <p className="mt-1">{ru ? '2) Отправьте это сообщение и фото чека (можно в Telegram боту).' : '2) Ин паём ва акси чекро фиристед (дар Telegram ба бот ҳам мешавад).'}</p>
          <p className="mt-1">{ru ? '3) Мы включим Pro — придёт уведомление.' : '3) Мо Pro-ро фаъол мекунем — хабар меояд.'}</p>
        </Card>
      )}
      <Card className="p-3 sm:p-4">
        <ChatThread mode="user" initialText={initial} />
      </Card>
      <p className="px-1 text-xs text-slate-500">
        {ru ? 'В Telegram можно ответить прямо на сообщение Ganj — нажмите «Ответить».' : 'Дар Telegram ба паёми Ganj мустақим ҷавоб додан мумкин — «Ответить»-ро пахш кунед.'}
      </p>
      <OwnerContact />
    </div>
  );
}
