-- 👑 Ganj Pro: тариф (то фаъол кардани соҳиб — хомӯш, ҳама чиз ройгон)
ALTER TABLE "User" ADD COLUMN "proUntil" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "trialUsedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "proRemindedAt" TIMESTAMP(3);
