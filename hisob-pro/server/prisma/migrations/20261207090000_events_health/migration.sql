-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'birthday',
    "date" TEXT NOT NULL,
    "yearly" BOOLEAN NOT NULL DEFAULT true,
    "giftBudget" DECIMAL(18,2),
    "remindDays" INTEGER NOT NULL DEFAULT 3,
    "lastBeforeKey" TEXT,
    "lastDayKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "waterOn" BOOLEAN NOT NULL DEFAULT false,
    "waterGoal" INTEGER NOT NULL DEFAULT 8,
    "waterStart" TEXT NOT NULL DEFAULT '08:00',
    "waterEnd" TEXT NOT NULL DEFAULT '22:00',
    "lastWaterAt" TIMESTAMP(3),
    "sleepOn" BOOLEAN NOT NULL DEFAULT false,
    "sleepTime" TEXT NOT NULL DEFAULT '23:00',
    "lastSleepDay" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaterLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WaterLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Event_userId_idx" ON "Event"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "HealthSettings_userId_key" ON "HealthSettings"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WaterLog_userId_day_key" ON "WaterLog"("userId", "day");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthSettings" ADD CONSTRAINT "HealthSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaterLog" ADD CONSTRAINT "WaterLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

