ALTER TABLE "PreAllocation"
  ADD COLUMN IF NOT EXISTS "counts_as_shift" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "executed_pre_allocation"
  ADD COLUMN IF NOT EXISTS "counts_as_shift" BOOLEAN NOT NULL DEFAULT false;
