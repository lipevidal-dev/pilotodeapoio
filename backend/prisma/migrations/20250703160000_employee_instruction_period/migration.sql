-- Período de instrução (início/fim) — após o fim, turnos voltam ao normal.
ALTER TABLE "Employee"
  ADD COLUMN "instruction_start_date" DATE,
  ADD COLUMN "instruction_end_date" DATE;
