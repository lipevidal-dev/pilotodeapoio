import { describe, expect, it } from "vitest";
import { filterStaleCrossMonthPreAllocations } from "../infrastructure/mappers/generation-input.mapper.js";

describe("filterStaleCrossMonthPreAllocations", () => {
  it("remove T8/ND CONTINUIDADE órfãos quando o mês anterior não fecha em T8", () => {
    const keptFp = {
      employeeId: "gabriel",
      date: new Date("2026-09-01T12:00:00.000Z"),
      label: "FOLGA PEDIDA",
      notes: "escala-manual",
    };
    const staleT8 = {
      employeeId: "julio",
      date: new Date("2026-09-01T12:00:00.000Z"),
      label: "T8",
      notes: "cross-month:2026-8",
    };
    const staleNd = {
      employeeId: "julio",
      date: new Date("2026-09-02T12:00:00.000Z"),
      label: "ND CONTINUIDADE",
      notes: "cross-month:2026-8",
    };

    const filtered = filterStaleCrossMonthPreAllocations([keptFp, staleT8, staleNd], {
      assignments: [
        { employeeUuid: "julio", date: "2026-08-31", shiftCode: "T7" },
        { employeeUuid: "gabriel", date: "2026-08-31", shiftCode: "T8" },
      ],
      allocations: [],
    });

    expect(filtered).toEqual([keptFp]);
  });

  it("mantém continuidade válida quando o mês anterior fecha em T8/T8", () => {
    const nd = {
      employeeId: "gabriel",
      date: new Date("2026-09-01T12:00:00.000Z"),
      label: "ND CONTINUIDADE",
      notes: "cross-month:2026-8",
    };

    const filtered = filterStaleCrossMonthPreAllocations([nd], {
      assignments: [
        { employeeUuid: "gabriel", date: "2026-08-30", shiftCode: "T8" },
        { employeeUuid: "gabriel", date: "2026-08-31", shiftCode: "T8" },
      ],
      allocations: [],
    });

    expect(filtered).toEqual([nd]);
  });

  it("mantém T8 dia 1 + ND dia 2 quando o mês anterior fecha com T8 isolado", () => {
    const t8 = {
      employeeId: "pao",
      date: new Date("2026-09-01T12:00:00.000Z"),
      label: "T8",
      notes: "cross-month:2026-8",
    };
    const nd = {
      employeeId: "pao",
      date: new Date("2026-09-02T12:00:00.000Z"),
      label: "ND CONTINUIDADE",
      notes: "cross-month:2026-8",
    };

    const filtered = filterStaleCrossMonthPreAllocations([t8, nd], {
      assignments: [{ employeeUuid: "pao", date: "2026-08-31", shiftCode: "T8" }],
      allocations: [],
    });

    expect(filtered).toEqual([t8, nd]);
  });
});
