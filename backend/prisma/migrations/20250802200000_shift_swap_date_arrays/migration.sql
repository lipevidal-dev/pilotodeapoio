-- Multi-day shift swaps: explicit date lists (not only consecutive pairLength).
ALTER TABLE "shift_swap_requests" ADD COLUMN IF NOT EXISTS "requester_dates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "shift_swap_requests" ADD COLUMN IF NOT EXISTS "target_dates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
