-- CreateEnum
CREATE TYPE "ShiftSwapKind" AS ENUM ('PEER', 'SELF');

-- AlterTable
ALTER TABLE "shift_swap_requests"
  ADD COLUMN "kind" "ShiftSwapKind" NOT NULL DEFAULT 'PEER',
  ADD COLUMN "target_date" DATE,
  ADD COLUMN "pair_length" INTEGER NOT NULL DEFAULT 1;
