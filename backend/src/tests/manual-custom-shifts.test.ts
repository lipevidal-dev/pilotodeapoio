import { describe, expect, it, vi } from "vitest";
import { manualCellBodySchema, manualRangeBodySchema } from "../interfaces/http/dto/manual-schedule-edit.dto.js";
import { ManualScheduleEditRepository } from "../infrastructure/repositories/manual-schedule-edit.repository.js";
import { SHIFT_ALLOCATION_TYPES } from "../domain/schedule/manual-edit-types.js";

describe("alocação manual ADM e FCF", () => {
  it.each(["ADM", "FCF"] as const)("aceita %s por período e persiste como turno", async (type) => {
    const employeeId = "2873b470-db88-450c-8499-237a75ea404e";
    const payload = manualRangeBodySchema.parse({ employeeId, startDate: "2026-09-10", endDate: "2026-09-12", type, mode: "set" });
    expect(manualCellBodySchema.safeParse({ employeeId, date: payload.startDate, type, mode: "set" }).success).toBe(true);
    const repo = new ManualScheduleEditRepository();
    const save = vi.spyOn(repo, "upsertShiftAssignment").mockResolvedValue({} as never);
    const preallocation = vi.spyOn(repo, "upsertPreAllocation");
    await repo.applyAllocationType("month", employeeId, payload.startDate, payload.type);
    expect(save).toHaveBeenCalledWith("month", employeeId, payload.startDate, type);
    expect(preallocation).not.toHaveBeenCalled();
    expect(SHIFT_ALLOCATION_TYPES.has(type)).toBe(true);
  });
});
