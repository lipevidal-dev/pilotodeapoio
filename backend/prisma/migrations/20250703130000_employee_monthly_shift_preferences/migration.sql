-- Preferências de turno mensais (portal colaborador)
CREATE TABLE "employee_monthly_shift_preferences" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "shift_id" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_monthly_shift_preferences_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "employee_monthly_shift_preferences_employee_id_year_month_idx"
    ON "employee_monthly_shift_preferences"("employee_id", "year", "month");

CREATE UNIQUE INDEX "employee_monthly_shift_preferences_employee_id_year_month_priority_key"
    ON "employee_monthly_shift_preferences"("employee_id", "year", "month", "priority");

CREATE UNIQUE INDEX "employee_monthly_shift_preferences_employee_id_year_month_shift_id_key"
    ON "employee_monthly_shift_preferences"("employee_id", "year", "month", "shift_id");

ALTER TABLE "employee_monthly_shift_preferences"
    ADD CONSTRAINT "employee_monthly_shift_preferences_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "employee_monthly_shift_preferences"
    ADD CONSTRAINT "employee_monthly_shift_preferences_shift_id_fkey"
    FOREIGN KEY ("shift_id") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;
