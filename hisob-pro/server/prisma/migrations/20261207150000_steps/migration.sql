-- AlterTable
ALTER TABLE "Habit" ADD COLUMN     "stepsGoal" INTEGER;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "stepsKeyHash" TEXT;

-- CreateTable
CREATE TABLE "StepLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "steps" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StepLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StepLog_userId_day_key" ON "StepLog"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "User_stepsKeyHash_key" ON "User"("stepsKeyHash");

-- AddForeignKey
ALTER TABLE "StepLog" ADD CONSTRAINT "StepLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

