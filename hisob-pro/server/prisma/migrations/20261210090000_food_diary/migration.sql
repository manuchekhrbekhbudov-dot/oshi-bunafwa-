-- AlterTable
ALTER TABLE "HealthSettings" ADD COLUMN     "foodAwaitDay" TEXT,
ADD COLUMN     "foodOn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "foodTime" TEXT NOT NULL DEFAULT '22:00',
ADD COLUMN     "lastFoodAskDay" TEXT;

-- CreateTable
CREATE TABLE "FoodLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "verdict" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoodLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FoodLog_userId_day_key" ON "FoodLog"("userId", "day");

-- AddForeignKey
ALTER TABLE "FoodLog" ADD CONSTRAINT "FoodLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
