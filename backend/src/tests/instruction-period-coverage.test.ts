import { describe, expect, it } from "vitest";
import { listPaoCoverageGaps } from "../domain/rules/coverage.js";
import type { ScheduleContext } from "../domain/schedule/types.js";

function ctxWithAssignment(input: {
  workDate: string;
  shiftCode: string;
  instructionStartDate?: string | null;
  instructionEndDate?: string | null;
}): ScheduleContext {
  return {
    year: 2026,
    month: 7,
    employees: [
      {
        id: 1,
        name: "Gabriel",
        role: "PAO",
        seniority: 1,
        instructionStartDate: input.instructionStartDate ?? null,
        instructionEndDate: input.instructionEndDate ?? null,
      },
    ],
    shifts: [],
    assignments: [
      {
        employeeId: 1,
        employeeName: "Gabriel",
        workDate: input.workDate,
        shiftCode: input.shiftCode,
      },
    ],
    allocations: [],
  };
}

describe("instruction period — cobertura PAO", () => {
  it("TI7 fora do período de instrução cobre T7", () => {
    const gaps = listPaoCoverageGaps(
      ctxWithAssignment({
        workDate: "2026-07-20",
        shiftCode: "TI7",
        instructionStartDate: "2026-07-01",
        instructionEndDate: "2026-07-19",
      }),
    );
    expect(gaps.filter((g) => g.date === "2026-07-20" && g.shiftCode === "T7")).toHaveLength(0);
  });

  it("TI7 dentro do período de instrução não cobre T7", () => {
    const gaps = listPaoCoverageGaps(
      ctxWithAssignment({
        workDate: "2026-07-20",
        shiftCode: "TI7",
        instructionStartDate: "2026-07-01",
        instructionEndDate: "2026-07-31",
      }),
    );
    expect(gaps.some((g) => g.date === "2026-07-20" && g.shiftCode === "T7")).toBe(true);
  });
});
