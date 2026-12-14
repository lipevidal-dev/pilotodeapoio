-- CreateEnum
CREATE TYPE "VacationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Vacation" ADD COLUMN "status" "VacationStatus" NOT NULL DEFAULT 'APPROVED';

-- CreateIndex
CREATE INDEX "Vacation_status_start_date_end_date_idx" ON "Vacation"("status", "start_date", "end_date");
