ALTER TABLE "PendingRegistration" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'register';
ALTER TABLE "PendingRegistration" ADD COLUMN "device" TEXT;
