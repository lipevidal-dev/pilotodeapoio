ALTER TABLE "Employee"
  ADD COLUMN IF NOT EXISTS "manual_schedule_only" BOOLEAN NOT NULL DEFAULT false;
