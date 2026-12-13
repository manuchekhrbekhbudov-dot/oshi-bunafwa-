-- 🧪 Санҷиши сарборӣ: 1 000 000 корбар. ТАНҲО дар базаи алоҳидаи санҷишӣ (ganj_load)!
\set ON_ERROR_STOP on
SET synchronous_commit = off;
\timing on
-- 1) корбарон: ҳама бо рақам, 30% бо email, 70% бо Telegram; №1 — соҳиб (аз ҳама пеш)
INSERT INTO "User"(id, name, email, phone, "telegramUserId", "passwordHash", language, "createdAt", "updatedAt")
SELECT 'u'||i, 'Корбар '||i,
       CASE WHEN i % 10 < 3 THEN 'user'||i||'@load.test' END,
       '+99290'||lpad(i::text, 7, '0'),
       CASE WHEN i % 10 < 7 THEN (100000000 + i)::text END,
       's1$16384$8$1$hrUYeXyAGtCSfjiaUhLzZw$QNZ8SkQOLSwm93VEEMQoRCpskJkgX_KUbxaXMy7ZAnw', CASE WHEN i % 4 = 0 THEN 'ru'::"Language" ELSE 'tg'::"Language" END,
       now() - interval '400 days' + (i * interval '30 seconds'), now()
FROM generate_series(1, 1000000) i;
-- 2) ҳисоб (1 нафарӣ) ва 14 категория
INSERT INTO "Account"(id, "userId", name, type, currency, "updatedAt")
SELECT 'a'||i, 'u'||i, 'Пули нақд', 'CASH', 'TJS', now() FROM generate_series(1, 1000000) i;
INSERT INTO "Category"(id, "userId", name, kind, "isSystem")
SELECT 'c'||i||'_'||k, 'u'||i, (ARRAY['Маош','Бизнес','Пул аз хориҷ','Дигар','Хӯрок','Нақлиёт','Коммуналӣ','Иҷора','Либос','Саломатӣ','Таҳсил','Тӯй','Алоқа','Дигар'])[k],
       CASE WHEN k <= 4 THEN 'INCOME'::"CategoryKind" ELSE 'EXPENSE'::"CategoryKind" END, true
FROM generate_series(1, 1000000) i, generate_series(1, 14) k;
-- 3) 10 амалиёт барои ҳар корбар (10 000 000)
INSERT INTO "Transaction"(id, "userId", "accountId", "categoryId", type, amount, currency, "occurredAt", "updatedAt")
SELECT 't'||i||'_'||j, 'u'||i, 'a'||i, 'c'||i||'_'||(CASE WHEN j = 1 THEN 1 ELSE 5 + (j % 9) END),
       CASE WHEN j = 1 THEN 'INCOME'::"TxType" ELSE 'EXPENSE'::"TxType" END,
       CASE WHEN j = 1 THEN 3000 ELSE 5 + (i * 7 + j * 13) % 200 END, 'TJS',
       now() - ((i + j * 3) % 60) * interval '1 day', now()
FROM generate_series(1, 1000000) i, generate_series(1, 10) j;
-- 4) 700 000 пайвасти Telegram
INSERT INTO "TelegramLink"(id, "userId", "chatId", step, "updatedAt")
SELECT 'l'||i, 'u'||i, (100000000 + i)::text, 'done', now() FROM generate_series(1, 1000000) i WHERE i % 10 < 7;
ANALYZE;
SELECT (SELECT count(*) FROM "User") users, (SELECT count(*) FROM "Category") cats, (SELECT count(*) FROM "Transaction") txs, (SELECT count(*) FROM "TelegramLink") links,
       pg_size_pretty(pg_database_size(current_database())) size;
