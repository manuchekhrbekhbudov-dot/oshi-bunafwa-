-- AlterTable
ALTER TABLE "HealthSettings" ADD COLUMN     "heightCm" INTEGER,
ADD COLUMN     "lastWeightAskDay" TEXT,
ADD COLUMN     "lastWorkoutDay" TEXT,
ADD COLUMN     "weightAskOn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "weightAwaitDay" TEXT,
ADD COLUMN     "weightGoal" DECIMAL(5,1),
ADD COLUMN     "workoutOn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "workoutTime" TEXT NOT NULL DEFAULT '07:30';

-- CreateTable
CREATE TABLE "WeightLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "kg" DECIMAL(5,1) NOT NULL,

    CONSTRAINT "WeightLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,

    CONSTRAINT "WorkoutLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WeightLog_userId_day_key" ON "WeightLog"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutLog_userId_day_key" ON "WorkoutLog"("userId", "day");

-- AddForeignKey
ALTER TABLE "WeightLog" ADD CONSTRAINT "WeightLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutLog" ADD CONSTRAINT "WorkoutLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
