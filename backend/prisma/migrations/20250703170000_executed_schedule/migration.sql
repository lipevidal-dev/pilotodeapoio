-- CreateTable
CREATE TABLE "executed_schedule_assignment" (
    "id" TEXT NOT NULL,
    "schedule_month_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "shift_code" TEXT NOT NULL,
    "label" TEXT,
    "source" "AssignmentSource" NOT NULL DEFAULT 'MANUAL',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "executed_schedule_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "executed_pre_allocation" (
    "id" TEXT NOT NULL,
    "schedule_month_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "label" TEXT NOT NULL,
    "notes" TEXT,
    "start_time" TEXT,
    "end_time" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "executed_pre_allocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "executed_schedule_assignment_schedule_month_id_date_idx" ON "executed_schedule_assignment"("schedule_month_id", "date");

-- CreateIndex
CREATE INDEX "executed_schedule_assignment_employee_id_idx" ON "executed_schedule_assignment"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "executed_schedule_assignment_schedule_month_id_employee_id_date_key" ON "executed_schedule_assignment"("schedule_month_id", "employee_id", "date");

-- CreateIndex
CREATE INDEX "executed_pre_allocation_schedule_month_id_idx" ON "executed_pre_allocation"("schedule_month_id");

-- CreateIndex
CREATE UNIQUE INDEX "executed_pre_allocation_schedule_month_id_employee_id_date_key" ON "executed_pre_allocation"("schedule_month_id", "employee_id", "date");

-- AddForeignKey
ALTER TABLE "executed_schedule_assignment" ADD CONSTRAINT "executed_schedule_assignment_schedule_month_id_fkey" FOREIGN KEY ("schedule_month_id") REFERENCES "ScheduleMonth"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "executed_schedule_assignment" ADD CONSTRAINT "executed_schedule_assignment_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "executed_pre_allocation" ADD CONSTRAINT "executed_pre_allocation_schedule_month_id_fkey" FOREIGN KEY ("schedule_month_id") REFERENCES "ScheduleMonth"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "executed_pre_allocation" ADD CONSTRAINT "executed_pre_allocation_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
