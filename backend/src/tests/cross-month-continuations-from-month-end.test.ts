import { describe, expect, it } from "vitest";
import { buildCrossMonthContinuationsFromMonthEnd } from "../domain/schedule/clean-engine/clean-cross-month-continuity.js";
import { CROSS_MONTH_ND_LABEL } from "../domain/schedule/operational-labels.js";

describe("buildCrossMonthContinuationsFromMonthEnd", () => {
  it("T8 em 29 e 30/09 gera ND CONTINUIDADE em 01/10", () => {
    const rows = buildCrossMonthContinuationsFromMonthEnd({
      year: 2026,
      month: 9,
      employees: [{ uuid: "wiltgen", role: "PAO" }],
      assignments: [
        { employeeUuid: "wiltgen", date: "2026-09-29", shiftCode: "T8" },
        { employeeUuid: "wiltgen", date: "2026-09-30", shiftCode: "T8" },
      ],
    });

    expect(rows).toEqual([
      { employeeUuid: "wiltgen", date: "2026-10-01", label: CROSS_MONTH_ND_LABEL },
    ]);
  });

  it("T8 só no dia 30 gera T8 em 01/10 e ND CONTINUIDADE em 02/10", () => {
    const rows = buildCrossMonthContinuationsFromMonthEnd({
      year: 2026,
      month: 9,
      employees: [{ uuid: "ana", role: "PAO" }],
      assignments: [{ employeeUuid: "ana", date: "2026-09-30", shiftCode: "T8" }],
    });

    expect(rows).toEqual([
      { employeeUuid: "ana", date: "2026-10-01", label: "T8" },
      { employeeUuid: "ana", date: "2026-10-02", label: CROSS_MONTH_ND_LABEL },
    ]);
  });

  it("6 dias consecutivos (25–30) gera FOLGA em 01/10", () => {
    const assignments = [25, 26, 27, 28, 29, 30].map((d) => ({
      employeeUuid: "felipe",
      date: `2026-09-${String(d).padStart(2, "0")}`,
      shiftCode: "T6",
    }));

    const rows = buildCrossMonthContinuationsFromMonthEnd({
      year: 2026,
      month: 9,
      employees: [{ uuid: "felipe", role: "PAO" }],
      assignments,
    });

    expect(rows).toEqual([
      { employeeUuid: "felipe", date: "2026-10-01", label: "FOLGA" },
    ]);
  });

  it("5 dias consecutivos (25–29) com dia 30 livre NÃO gera FOLGA em 01/10", () => {
    const assignments = [25, 26, 27, 28, 29].map((d) => ({
      employeeUuid: "felipe",
      date: `2026-09-${String(d).padStart(2, "0")}`,
      shiftCode: "T6",
    }));

    const rows = buildCrossMonthContinuationsFromMonthEnd({
      year: 2026,
      month: 9,
      employees: [{ uuid: "felipe", role: "PAO" }],
      assignments,
    });

    expect(rows).toEqual([]);
  });

  it("curso/voo contam na sequência 6x1 junto com turnos", () => {
    const rows = buildCrossMonthContinuationsFromMonthEnd({
      year: 2026,
      month: 9,
      employees: [{ uuid: "helio", role: "PAO" }],
      assignments: [
        { employeeUuid: "helio", date: "2026-09-28", shiftCode: "T6" },
        { employeeUuid: "helio", date: "2026-09-29", shiftCode: "T6" },
        { employeeUuid: "helio", date: "2026-09-30", shiftCode: "T6" },
      ],
      blocks: [
        { employeeUuid: "helio", date: "2026-09-25", label: "CURSO" },
        { employeeUuid: "helio", date: "2026-09-26", label: "VOO" },
        { employeeUuid: "helio", date: "2026-09-27", label: "SIMULADOR" },
      ],
    });

    expect(rows).toEqual([
      { employeeUuid: "helio", date: "2026-10-01", label: "FOLGA" },
    ]);
  });
});
