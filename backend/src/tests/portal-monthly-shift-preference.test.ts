import { describe, expect, it, vi } from "vitest";

vi.mock("../infrastructure/database/prisma-client.js", () => ({
  prisma: {
    employeePreferredShift: { findMany: vi.fn() },
    employeeMonthlyShiftPreference: { findMany: vi.fn() },
  },
}));

import { prisma } from "../infrastructure/database/prisma-client.js";
import { ScheduleRepository } from "../infrastructure/repositories/schedule.repository.js";

describe("ScheduleRepository.listPreferredShiftsForMonth", () => {
  it("prioriza preferência mensal do portal sobre cadastro permanente", async () => {
    vi.mocked(prisma.employeeMonthlyShiftPreference.findMany).mockResolvedValue([
      {
        employeeId: "emp-1",
        shift: { code: "T7" },
      },
    ] as never);
    vi.mocked(prisma.employeePreferredShift.findMany).mockResolvedValue([
      {
        employeeId: "emp-1",
        shift: { code: "T6" },
      },
      {
        employeeId: "emp-2",
        shift: { code: "T8" },
      },
    ] as never);

    const repo = new ScheduleRepository();
    const rows = await repo.listPreferredShiftsForMonth(2026, 7);

    expect(rows).toEqual([
      { employeeUuid: "emp-1", shiftCode: "T7" },
      { employeeUuid: "emp-2", shiftCode: "T8" },
    ]);
  });
});
