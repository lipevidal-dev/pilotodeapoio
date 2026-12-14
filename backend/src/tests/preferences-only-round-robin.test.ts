import { describe, expect, it } from "vitest";
import { generateCleanSchedule } from "../domain/schedule/clean-engine/clean-engine.js";
import { MOTOR_VERSION_NEXT } from "../domain/schedule/engine-metadata.js";
import type { GenerationInput, GenerationInputEmployee } from "../domain/schedule/generation-types.js";
import type { Employee } from "../domain/employee/types.js";
import type { Shift } from "../domain/shift/types.js";

function emp(id: number, name: string, seniority: number): GenerationInputEmployee {
  const employee: Employee = { id, name, role: "PAO", seniority };
  return { uuid: `uuid-${id}`, domainId: id, employee };
}

function baseShifts(): Shift[] {
  return [
    { code: "T6", startTime: "06:00", endTime: "14:00", role: "PAO", active: true },
    { code: "T7", startTime: "14:00", endTime: "22:00", role: "PAO", active: true },
    { code: "T8", startTime: "22:00", endTime: "06:00", role: "PAO", active: true },
    { code: "T9", startTime: "10:00", endTime: "18:00", role: "PAO", active: true },
  ];
}

describe("preferencesOnly — lista por senioridade", () => {
  it("com Luccas e Hélio de folga, Felipe (próximo da lista) recebe T6 antes do Wiltgen", () => {
    const paos = [
      emp(1, "Luccas", 1),
      emp(3, "Helio", 3),
      emp(7, "Felipe", 7),
      emp(10, "Wiltgen", 10),
      emp(2, "Vinicius", 2),
      emp(8, "Antonio", 8),
    ];
    const preferredShifts = new Map<number, Set<string>>([
      [1, new Set(["T6"])],
      [3, new Set(["T6"])],
      [7, new Set(["T6"])],
      [10, new Set(["T6"])],
      [2, new Set(["T8"])],
      [8, new Set(["T8"])],
    ]);

    // Luccas e Hélio de FOLGA PEDIDA em quase todo o mês — só sobra a lista a partir do Felipe.
    const lockedAllocations = [];
    for (let day = 1; day <= 28; day++) {
      const date = `2026-09-${String(day).padStart(2, "0")}`;
      lockedAllocations.push({ employeeUuid: "uuid-1", date, label: "FOLGA PEDIDA" });
      lockedAllocations.push({ employeeUuid: "uuid-3", date, label: "FOLGA PEDIDA" });
    }

    const input: GenerationInput = {
      year: 2026,
      month: 9,
      employees: paos,
      shifts: baseShifts(),
      lockedAllocations,
      vacationDays: [],
      approvedDayOff: [],
      flightDays: [],
      preferredShifts,
    };

    const result = generateCleanSchedule(input, {
      motorVersion: MOTOR_VERSION_NEXT,
      preferencesOnly: true,
      allowedShiftCodes: ["T6", "T8"],
      coverageShiftCodes: ["T6", "T8"],
      motorParams: {
        pao_shift_meta_turnos__T6: 11,
        pao_shift_meta_turnos__T8: 11,
        pao_shift_agrupamento_turnos__T6: 3,
      },
      enabledRules: {
        preferred_shifts: true,
        pao_meta_turnos: true,
        t8_t8_nd: true,
        coverage_t6: true,
        coverage_t8: true,
        locked_preallocations: true,
        pao_espacamento_turnos: false,
        fcf_weekday_shift: false,
      },
    });

    const t6Dates = (uuid: string) =>
      result.assignments
        .filter((a) => a.employeeUuid === uuid && a.shiftCode === "T6")
        .map((a) => a.date)
        .sort();

    const luccas = t6Dates("uuid-1");
    const helio = t6Dates("uuid-3");
    const felipe = t6Dates("uuid-7");
    const wiltgen = t6Dates("uuid-10");

    expect(luccas).toHaveLength(0);
    expect(helio).toHaveLength(0);
    // Rodízio de blocos: Felipe (mais sênior disponível) abre a rodada —
    // o 1º bloco dele vem antes do 1º bloco do Wiltgen.
    expect(felipe.length).toBeGreaterThan(0);
    if (wiltgen.length > 0) {
      expect(felipe[0]! < wiltgen[0]!).toBe(true);
    }
  });
});
