-- 1 000 000 корбар: соҳиб, рӯйхати админ ва омор бе мураттабсозии тамоми ҷадвал
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");
CREATE INDEX "User_blockedAt_idx" ON "User"("blockedAt");
