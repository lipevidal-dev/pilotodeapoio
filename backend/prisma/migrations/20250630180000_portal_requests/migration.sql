-- AssignmentSource.REQUEST (portal — voo pendente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'AssignmentSource' AND e.enumlabel = 'REQUEST'
  ) THEN
    ALTER TYPE "AssignmentSource" ADD VALUE 'REQUEST';
  END IF;
END $$;

-- Vínculo opcional User → Employee
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "employee_id" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'User_employee_id_fkey'
  ) THEN
    ALTER TABLE "User"
      ADD CONSTRAINT "User_employee_id_fkey"
      FOREIGN KEY ("employee_id") REFERENCES "Employee"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
