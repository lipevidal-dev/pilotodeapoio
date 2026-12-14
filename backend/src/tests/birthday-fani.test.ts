import { describe, expect, it } from "vitest";
import { FANI_LABEL } from "../domain/rules/birthday.js";
import { planBirthdayFaniForMonth } from "../domain/schedule/birthday-fani-plan.js";
import { generateCleanSchedule } from "../domain/schedule/clean-engine/clean-engine.js";
import type { GenerationInput, GenerationInputEmployee } from "../domain/schedule/generation-types.js";
import type { Employee } from "../domain/employee/types.js";
import type { Shift } from "../domain/shift/types.js";

function emp(id: number, name: string, birthDate?: string | null): GenerationInputEmployee {
  const employee: Employee = { id, name, role: "PAO", seniority: id, birthDate: birthDate ?? null };
  return { uuid: `uuid-${id}`, domainId: id, employee };
}

function baseShifts(): Shift[] {
  return [
    { code: "T6", startTime: "06:00", endTime: "14:00", role: "PAO", active: true },
    { code: "T7", startTime: "14:00", endTime: "22:00", role: "PAO", active: true },
    { code: "T8", startTime: "22:00", endTime: "06:00", role: "PAO", active: true },
  ];
}

function baseInput(paos: GenerationInputEmployee[], overrides: Partial<GenerationInput> = {}): GenerationInput {
  return {
    year: 2026,
    month: 7,
    employees: paos,
    shifts: baseShifts(),
    lockedAllocations: [],
    vacationDays: [],
    approvedDayOff: [],
    flightDays: [],
    ...overrides,
  };
}

describe("birthday FANI plan", () => {
  it("planeja FANI e folga no dia seguinte", () => {
    const rows = planBirthdayFaniForMonth({
      birthDate: "1990-07-05",
      year: 2026,
      month: 7,
      blocksByDate: new Map(),
    });
    expect(rows).toEqual([
      { date: "2026-07-05", label: FANI_LABEL, notes: "auto:birthday-fani" },
      { date: "2026-07-06", label: "FOLGA", notes: "auto:post-fani-folga" },
    ]);
  });

  it("não sobrescreve férias no aniversário", () => {
    const rows = planBirthdayFaniForMonth({
      birthDate: "1990-07-05",
      year: 2026,
      month: 7,
      blocksByDate: new Map([["2026-07-05", "FÉRIAS"]]),
    });
    expect(rows.some((r) => r.label === FANI_LABEL)).toBe(false);
  });

  it("continua folga pós-FANI do mês anterior", () => {
    const rows = planBirthdayFaniForMonth({
      birthDate: "1990-06-30",
      year: 2026,
      month: 7,
      blocksByDate: new Map(),
      prevMonthFaniDate: "2026-06-30",
    });
    expect(rows).toEqual([{ date: "2026-07-01", label: "FOLGA", notes: "auto:post-fani-folga" }]);
  });
});

describe("CleanEngine FANI", () => {
  it("gera FANI e folga no dia seguinte a partir do birthDate", () => {
    const paos = [emp(1, "Ana", "1985-07-05"), emp(2, "Bruno"), emp(3, "Carla"), emp(4, "Diego")];
    const result = generateCleanSchedule(baseInput(paos));
    expect(
      result.allocations.some(
        (a) => a.employeeUuid === "uuid-1" && a.date === "2026-07-05" && a.label === FANI_LABEL,
      ),
    ).toBe(true);
    expect(
      result.allocations.some(
        (a) => a.employeeUuid === "uuid-1" && a.date === "2026-07-06" && a.label === "FOLGA",
      ),
    ).toBe(true);
    expect(
      result.assignments.some((a) => a.employeeUuid === "uuid-1" && a.date === "2026-07-05"),
    ).toBe(false);
  });

  it("remove turno pré-alocado do dia seguinte para garantir a folga pós-FANI", () => {
    const paos = [emp(1, "Castanho", "1985-07-05"), emp(2, "Bruno"), emp(3, "Carla"), emp(4, "Diego")];
    const result = generateCleanSchedule(
      baseInput(paos, {
        lockedAllocations: [{ employeeUuid: "uuid-1", date: "2026-07-06", label: "T6" }],
      }),
    );

    expect(
      result.allocations.some(
        (a) => a.employeeUuid === "uuid-1" && a.date === "2026-07-06" && a.label === "FOLGA",
      ),
    ).toBe(true);
    expect(
      result.assignments.some((a) => a.employeeUuid === "uuid-1" && a.date === "2026-07-06"),
    ).toBe(false);
  });

  it("registra conflito quando férias ocupam o aniversário", () => {
    const paos = [emp(1, "Ana", "1985-07-05"), emp(2, "Bruno"), emp(3, "Carla"), emp(4, "Diego")];
    const result = generateCleanSchedule(
      baseInput(paos, {
        vacationDays: [{ employeeUuid: "uuid-1", date: "2026-07-05" }],
      }),
    );
    expect(result.violations.some((v) => v.type === "FANI CONFLITO")).toBe(true);
    expect(
      result.allocations.some(
        (a) => a.employeeUuid === "uuid-1" && a.date === "2026-07-05" && a.label === FANI_LABEL,
      ),
    ).toBe(false);
  });
});
