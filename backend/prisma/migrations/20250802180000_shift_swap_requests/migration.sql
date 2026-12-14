-- CreateEnum
CREATE TYPE "ShiftSwapStatus" AS ENUM ('OFFERED', 'AWAITING_ADMIN', 'APPROVED', 'REJECTED_BY_TARGET', 'REJECTED_BY_ADMIN', 'CANCELLED');

-- CreateTable
CREATE TABLE "shift_swap_requests" (
    "id" TEXT NOT NULL,
    "schedule_month_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "requester_employee_id" TEXT NOT NULL,
    "target_employee_id" TEXT NOT NULL,
    "requester_shift_code" TEXT NOT NULL,
    "target_shift_code" TEXT NOT NULL,
    "status" "ShiftSwapStatus" NOT NULL DEFAULT 'OFFERED',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "responded_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "shift_swap_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shift_swap_requests_schedule_month_id_status_idx" ON "shift_swap_requests"("schedule_month_id", "status");

-- CreateIndex
CREATE INDEX "shift_swap_requests_target_employee_id_status_idx" ON "shift_swap_requests"("target_employee_id", "status");

-- CreateIndex
CREATE INDEX "shift_swap_requests_requester_employee_id_status_idx" ON "shift_swap_requests"("requester_employee_id", "status");

-- CreateIndex
CREATE INDEX "shift_swap_requests_date_status_idx" ON "shift_swap_requests"("date", "status");

-- AddForeignKey
ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_schedule_month_id_fkey" FOREIGN KEY ("schedule_month_id") REFERENCES "ScheduleMonth"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_requester_employee_id_fkey" FOREIGN KEY ("requester_employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_target_employee_id_fkey" FOREIGN KEY ("target_employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
