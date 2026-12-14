import { describe, expect, it } from "vitest";
import { buildOperationalCadastroDisplay } from "../application/mappers/operational-cadastro-display.mapper.js";

describe("buildOperationalCadastroDisplay — férias pendentes", () => {
  it("expõe FÉRIAS pendentes com metadata PENDING e requestId", () => {
    const rows = buildOperationalCadastroDisplay({
      vacationDays: [],
      pendingVacations: [
        { id: "vac-1", employeeUuid: "emp-1", date: "2026-08-10", notes: "quinzena" },
        { id: "vac-1", employeeUuid: "emp-1", date: "2026-08-11" },
      ],
      approvedDayOffs: [],
      flightDays: [],
      preAllocations: [],
    });

    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.label === "FÉRIAS")).toBe(true);
    expect(rows.every((r) => r.metadata?.requestStatus === "PENDING")).toBe(true);
    expect(rows.every((r) => r.metadata?.requestId === "vac-1")).toBe(true);
  });

  it("prioriza férias aprovadas sobre pendentes no mesmo dia", () => {
    const rows = buildOperationalCadastroDisplay({
      vacationDays: [{ employeeUuid: "emp-1", date: "2026-08-10" }],
      pendingVacations: [{ id: "vac-pend", employeeUuid: "emp-1", date: "2026-08-10" }],
      approvedDayOffs: [],
      flightDays: [],
      preAllocations: [],
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.metadata?.requestStatus).toBe("APPROVED");
  });
});
