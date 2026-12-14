import { describe, expect, it } from "vitest";
import { generateCleanSchedule } from "../domain/schedule/clean-engine/clean-engine.js";
import { fillDailyRateioAllocation } from "../domain/schedule/clean-engine/clean-daily-allocation.js";
import { CleanWorkspace } from "../domain/schedule/clean-engine/clean-workspace.js";
import { MOTOR_VERSION_NEXT } from "../domain/schedule/engine-metadata.js";
import { paoShiftParamId } from "../domain/schedule/next-motor/next-motor-shift-params.js";
import type { GenerationInput, GenerationInputEmployee } from "../domain/schedule/generation-types.js";
import type { Employee } from "../domain/employee/types.js";
import type { Shift } from "../domain/shift/types.js";

function emp(
  id: number,
  name: string,
  role: Employee["role"] = "PAO",
  seniority = id,
): GenerationInputEmployee {
  return { uuid: `uuid-${id}`, domainId: id, employee: { id, name, role, seniority } };
}

function baseShifts(): Shift[] {
  return [
    { code: "T6", startTime: "06:00", endTime: "14:00", role: "PAO", active: true },
    { code: "T7", startTime: "14:00", endTime: "22:00", role: "PAO", active: true },
    { code: "T8", startTime: "22:00", endTime: "06:00", role: "PAO", active: true },
  ];
}

describe("fillDailyRateioAllocation", () => {
  it("dia 1 T8: senior bloqueado — próximo PAO viável (senioridade) cobre", () => {
    const paos = [emp(1, "Senior", "PAO", 1), emp(2, "Junior", "PAO", 50)];
    paos[0]!.uuid = "uuid-senior";
    paos[1]!.uuid = "uuid-junior";
    const input: GenerationInput = {
      year: 2026,
      month: 7,
      employees: paos,
      shifts: baseShifts(),
      lockedAllocations: [
        { employeeUuid: "uuid-senior", date: "2026-07-01", label: "SIMULADOR" },
      ],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
      preferredShifts: new Map([
        [1, new Set(["T8"])],
        [2, new Set(["T8"])],
      ]),
    };
    const options = {
      scopeEmployeeUuids: ["uuid-senior", "uuid-junior"],
      motorVersion: MOTOR_VERSION_NEXT,
      coverageShiftCodes: ["T8"],
      enabledRules: {
        preferred_shifts: true,
        pao_meta_turnos: true,
        pao_espacamento_turnos: true,
        t8_t8_nd: true,
        locked_preallocations: true,
        coverage_t8: true,
      },
      motorParams: { pao_meta_turnos: 4, pao_espacamento_turnos: 4, pao_max_consecutivos: 6 },
    };
    const result = generateCleanSchedule(input, options);
    const t8Day1 = result.assignments.filter(
      (a) => a.date === "2026-07-01" && a.shiftCode.toUpperCase() === "T8",
    );
    expect(t8Day1).toHaveLength(1);
    expect(t8Day1[0]!.employeeUuid).toBe("uuid-junior");
  });

  it("fase DAILY não aloca turno não preferido — só cobertura residual", () => {
    const t6Pref = emp(1, "PrefT6", "PAO", 1);
    const t7Pref = emp(2, "PrefT7", "PAO", 2);
    t6Pref.uuid = "uuid-t6";
    t7Pref.uuid = "uuid-t7";
    const input: GenerationInput = {
      year: 2026,
      month: 7,
      employees: [t6Pref, t7Pref],
      shifts: baseShifts(),
      lockedAllocations: [],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
      preferredShifts: new Map([
        [1, new Set(["T6"])],
        [2, new Set(["T7"])],
      ]),
    };
    const options = {
      scopeEmployeeUuids: ["uuid-t6", "uuid-t7"],
      motorVersion: MOTOR_VERSION_NEXT,
      coverageShiftCodes: ["T6", "T7"],
      enabledRules: {
        preferred_shifts: true,
        pao_meta_turnos: true,
        coverage_t6: true,
        coverage_t7: true,
      },
      motorParams: { pao_meta_turnos: 8 },
    };
    const ws = new CleanWorkspace(input, options);
    fillDailyRateioAllocation(ws);
    const t6OnT7Pref = [...ws.planned.entries()].filter(
      ([key, code]) => key.startsWith("2|") && code.toUpperCase() === "T6",
    );
    const t7OnT6Pref = [...ws.planned.entries()].filter(
      ([key, code]) => key.startsWith("1|") && code.toUpperCase() === "T7",
    );
    expect(t6OnT7Pref).toHaveLength(0);
    expect(t7OnT6Pref).toHaveLength(0);
  });

  it("T6: tenta bloco de 4 antes de bloco de 3 quando ambos cabem", () => {
    const senior = emp(1, "Senior", "PAO", 1);
    senior.uuid = "uuid-senior";
    const input: GenerationInput = {
      year: 2026,
      month: 7,
      employees: [senior],
      shifts: baseShifts(),
      lockedAllocations: [],
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
      preferredShifts: new Map([[1, new Set(["T6"])]]),
    };
    const options = {
      scopeEmployeeUuids: ["uuid-senior"],
      motorVersion: MOTOR_VERSION_NEXT,
      coverageShiftCodes: ["T6"],
      enabledRules: {
        preferred_shifts: true,
        pao_meta_turnos: true,
        pao_espacamento_turnos: true,
        coverage_t6: true,
      },
      motorParams: {
        pao_meta_turnos: 20,
        [paoShiftParamId("agrupamento_turnos", "T6")]: 4,
        [paoShiftParamId("meta_turnos", "T6")]: 20,
      },
    };
    const ws = new CleanWorkspace(input, options);
    fillDailyRateioAllocation(ws);
    const t6Dates = ws.days
      .filter((d) => ws.getShiftOnDay(1, d)?.toUpperCase() === "T6")
      .sort();
    expect(t6Dates.slice(0, 4)).toEqual([
      "2026-07-01",
      "2026-07-02",
      "2026-07-03",
      "2026-07-04",
    ]);
  });
});
