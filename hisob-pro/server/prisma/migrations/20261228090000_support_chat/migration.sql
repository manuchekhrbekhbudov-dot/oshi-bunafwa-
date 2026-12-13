-- 💬 Чат бо клиент (Notice → ду тарафа)
ALTER TABLE "Notice" ADD COLUMN "fromUser" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Notice" ADD COLUMN "adminReadAt" TIMESTAMP(3);
ALTER TABLE "Notice" ADD COLUMN "tgMessageId" INTEGER;
CREATE INDEX "Notice_fromUser_adminReadAt_idx" ON "Notice"("fromUser", "adminReadAt");
