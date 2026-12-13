/** 💬 Дастгирӣ — чат бо соҳиби Ganj */
import { useI18n } from '../i18n';
import { Card, PageHeader } from '../components/ui/misc';
import { ChatThread } from '../components/ChatThread';
import { OwnerContact } from './InfoPages';

export default function SupportPage() {
  const { lang } = useI18n();
  const ru = lang === 'ru';
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={ru ? '💬 Поддержка' : '💬 Дастгирӣ'} subtitle={ru ? 'Вопрос, идея или проблема — напишите, ответим здесь и в Telegram' : 'Савол, фикр ё мушкил — нависед, ҷавоб дар ҳамин ҷо ва дар Telegram меояд'} />
      <Card className="p-3 sm:p-4">
        <ChatThread mode="user" />
      </Card>
      <p className="px-1 text-xs text-slate-500">
        {ru ? 'В Telegram можно ответить прямо на сообщение Ganj — нажмите «Ответить».' : 'Дар Telegram ба паёми Ganj мустақим ҷавоб додан мумкин — «Ответить»-ро пахш кунед.'}
      </p>
      <OwnerContact />
    </div>
  );
}
