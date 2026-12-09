-- CreateTable
CREATE TABLE "Kid" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL DEFAULT '🧒',
    "currency" "Currency" NOT NULL DEFAULT 'TJS',
    "allowance" DECIMAL(18,2),
    "allowanceDay" INTEGER NOT NULL DEFAULT 1,
    "lastAllowanceKey" TEXT,
    "goalTitle" TEXT,
    "goalAmount" DECIMAL(18,2),
    "goalReachedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Kid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KidTx" (
    "id" TEXT NOT NULL,
    "kidId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KidTx_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Kid_ownerId_idx" ON "Kid"("ownerId");

-- CreateIndex
CREATE INDEX "KidTx_kidId_idx" ON "KidTx"("kidId");

-- AddForeignKey
ALTER TABLE "Kid" ADD CONSTRAINT "Kid_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidTx" ADD CONSTRAINT "KidTx_kidId_fkey" FOREIGN KEY ("kidId") REFERENCES "Kid"("id") ON DELETE CASCADE ON UPDATE CASCADE;
