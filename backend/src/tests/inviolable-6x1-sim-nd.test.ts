import { describe, expect, it } from "vitest";
import { canWork } from "../domain/rules/eligibility.js";
import { consecutiveWorkCount } from "../domain/rules/consecutive.js";
import { assignmentKey } from "../domain/schedule/types.js";
import { CleanWorkspace } from "../domain/schedule/clean-engine/clean-workspace.js";
import { MOTOR_VERSION_NEXT, MOTOR_VERSION_CLEAN } from "../domain/schedule/engine-metadata.js";
import { validateT8NdStructure } from "../domain/schedule/clean-engine/clean-validator.js";
import type { GenerationInput, GenerationInputEmployee } from "../domain/schedule/generation-types.js";
import type { Employee } from "../domain/employee/types.js";
import type { Shift } from "../domain/shift/types.js";

function emp(id: number, name: string): GenerationInputEmployee {
  const employee: Employee = { id, name, role: "PAO", seniority: id };
  return { uuid: `uuid-${id}`, domainId: id, employee };
}

function baseShifts(): Shift[] {
  return [
    { code: "T6", startTime: "06:00", endTime: "14:00", role: "PAO", active: true },
    { code: "T7", startTime: "14:00", endTime: "22:00", role: "PAO", active: true },
    { code: "T8", startTime: "22:00", endTime: "06:00", role: "PAO", active: true },
  ];
}

describe("invioláveis: 6x1 com SIMULADOR e ND", () => {
  it("SIMULADOR conta na continuidade mesmo sem continuityBlocked explícito", () => {
    const shiftMap = {
      T7: { code: "T7", startTime: "14:00", endTime: "22:00", role: "PAO" as const, active: true },
    };
    const planned = new Map([
      [assignmentKey(1, "2026-09-02"), "T7"],
      [assignmentKey(1, "2026-09-06"), "T7"],
      [assignmentKey(1, "2026-09-07"), "T7"],
    ]);
    const blocked = new Map([
      [assignmentKey(1, "2026-09-03"), "SIMULADOR"],
      [assignmentKey(1, "2026-09-04"), "SIMULADOR"],
      [assignmentKey(1, "2026-09-05"), "SIMULADOR"],
    ]);
    expect(consecutiveWorkCount(1, "2026-09-08", planned, blocked)).toBe(6);

    const r = canWork(
      { id: 1, name: "Gabriel", role: "PAO", seniority: 1 },
      "2026-09-08",
      "T7",
      blocked,
      planned,
      { shiftMap, roleByEmployeeId: new Map([[1, "PAO"]]) },
    );
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/6 dias/);
  });

  it("workspace CLEAN também bloqueia 7º dia com SIM no meio (caso Gabriel)", () => {
    const gabriel = emp(1, "Gabriel");
    gabriel.uuid = "uuid-gabriel";
    const input: GenerationInput = {
      year: 2026,
      month: 9,
      employees: [gabriel],
      shifts: baseShifts(),
      lockedAllocations: [
        { employeeUuid: "uuid-gabriel", date: "2026-09-03", label: "SIMULADOR" },
        { employeeUuid: "uuid-gabriel", date: "2026-09-04", label: "SIMULADOR" },
        { employeeUuid: "uuid-gabriel", date: "2026-09-05", label: "SIMULADOR" },
      ],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
    };
    const ws = new CleanWorkspace(input, {
      motorVersion: MOTOR_VERSION_CLEAN,
      coverageShiftCodes: ["T6", "T7", "T8"],
      enabledRules: { locked_preallocations: true },
    });
    ws.applyLockedPreAllocations();
    expect(ws.tryAssign("uuid-gabriel", "2026-09-02", "T7", "TEST")).toBe(true);
    expect(ws.tryAssign("uuid-gabriel", "2026-09-06", "T7", "TEST")).toBe(true);
    expect(ws.tryAssign("uuid-gabriel", "2026-09-07", "T7", "TEST")).toBe(true);
    expect(ws.tryAssign("uuid-gabriel", "2026-09-08", "T7", "TEST")).toBe(false);
  });

  it("workspace NEXT bloqueia 7º dia com SIM no meio", () => {
    const gabriel = emp(1, "Gabriel");
    gabriel.uuid = "uuid-gabriel";
    const input: GenerationInput = {
      year: 2026,
      month: 9,
      employees: [gabriel],
      shifts: baseShifts(),
      lockedAllocations: [
        { employeeUuid: "uuid-gabriel", date: "2026-09-03", label: "SIMULADOR" },
        { employeeUuid: "uuid-gabriel", date: "2026-09-04", label: "SIMULADOR" },
        { employeeUuid: "uuid-gabriel", date: "2026-09-05", label: "SIMULADOR" },
      ],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
    };
    const ws = new CleanWorkspace(input, {
      motorVersion: MOTOR_VERSION_NEXT,
      coverageShiftCodes: ["T6", "T7", "T8"],
      enabledRules: { max_6_consecutive: true, locked_preallocations: true },
      motorParams: { pao_max_consecutivos: 6 },
    });
    ws.applyLockedPreAllocations();
    expect(ws.tryAssign("uuid-gabriel", "2026-09-02", "T7", "TEST")).toBe(true);
    expect(ws.tryAssign("uuid-gabriel", "2026-09-06", "T7", "TEST")).toBe(true);
    expect(ws.tryAssign("uuid-gabriel", "2026-09-07", "T7", "TEST")).toBe(true);
    expect(ws.checkCanWork("uuid-gabriel", "2026-09-08", "T7").ok).toBe(false);
  });

  it("remove ND órfão sem par T8/T8", () => {
    const pao = emp(1, "Alexandre");
    pao.uuid = "uuid-a";
    const input: GenerationInput = {
      year: 2026,
      month: 9,
      employees: [pao],
      shifts: baseShifts(),
      lockedAllocations: [],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
    };
    const ws = new CleanWorkspace(input, {
      motorVersion: MOTOR_VERSION_NEXT,
      coverageShiftCodes: ["T8"],
      enabledRules: { t8_t8_nd: true },
    });
    ws.setBlockDay("uuid-a", "2026-09-08", "ND");
    ws.setBlockDay("uuid-a", "2026-09-09", "ND");
    ws.scrubOrphanNdAllocations();
    expect(ws.getBlockLabel(1, "2026-09-08")).toBeUndefined();
    expect(ws.getBlockLabel(1, "2026-09-09")).toBeUndefined();
  });

  it("mantém ND válido após T8/T8", () => {
    const pao = emp(1, "Alexandre");
    pao.uuid = "uuid-a";
    const input: GenerationInput = {
      year: 2026,
      month: 9,
      employees: [pao],
      shifts: baseShifts(),
      lockedAllocations: [],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
    };
    const ws = new CleanWorkspace(input, {
      motorVersion: MOTOR_VERSION_NEXT,
      coverageShiftCodes: ["T8"],
    });
    expect(ws.tryAssign("uuid-a", "2026-09-06", "T8", "TEST")).toBe(true);
    expect(ws.tryAssign("uuid-a", "2026-09-07", "T8", "TEST")).toBe(true);
    ws.setBlockDay("uuid-a", "2026-09-08", "ND");
    ws.scrubOrphanNdAllocations();
    expect(ws.getBlockLabel(1, "2026-09-08")?.toUpperCase()).toBe("ND");
  });

  it("validador marca ND órfão", () => {
    const issues = validateT8NdStructure(
      {
        year: 2026,
        month: 9,
        employees: [],
        shifts: [],
        lockedAllocations: [],
        vacationDays: [],
        approvedDayOff: [],
        flightDays: [],
      },
      [],
      [{ employeeUuid: "uuid-a", date: "2026-09-09", label: "ND" }],
    );
    expect(issues.some((i) => i.type === "ORPHAN_ND")).toBe(true);
  });

  it("ND em 02/08 válido com T8 em 31/07 (histórico) + T8 em 01/08", () => {
    const issues = validateT8NdStructure(
      {
        year: 2026,
        month: 8,
        employees: [],
        shifts: [],
        lockedAllocations: [],
        vacationDays: [],
        approvedDayOff: [],
        flightDays: [],
        crossMonthHistory: {
          assignments: [{ employeeUuid: "uuid-alex", date: "2026-07-31", shiftCode: "T8" }],
          allocations: [],
        },
      },
      [{ employeeUuid: "uuid-alex", date: "2026-08-01", shiftCode: "T8" }],
      [{ employeeUuid: "uuid-alex", date: "2026-08-02", label: "ND" }],
    );
    expect(issues.filter((i) => i.type === "ORPHAN_ND")).toHaveLength(0);
  });
});
