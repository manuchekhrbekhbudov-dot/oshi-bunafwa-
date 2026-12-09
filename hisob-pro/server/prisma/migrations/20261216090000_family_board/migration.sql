-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "familyMemberId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "lastFamilyWeekKey" TEXT;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;
