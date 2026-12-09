-- AlterTable
ALTER TABLE "HealthSettings" ADD COLUMN     "lastPrayerKey" TEXT,
ADD COLUMN     "prayerOn" BOOLEAN NOT NULL DEFAULT false;
