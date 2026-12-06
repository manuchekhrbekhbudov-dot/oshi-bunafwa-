-- AlterTable
ALTER TABLE "User" ADD COLUMN     "payday" INTEGER,
ADD COLUMN     "spendReserve" DECIMAL(18,2) NOT NULL DEFAULT 0;

