import { describe, expect, it, vi } from "vitest";
import { ExecutedScheduleUseCase } from "../application/use-cases/executed-schedule.use-case.js";
import { ScheduleNotPublishedError } from "../application/errors/schedule.errors.js";

describe("executed schedule — espelho independente", () => {
  it("inicializa a partir da planejada quando publicada e vazia", async () => {
    const monthRecord = {
      id: "m1",
      year: 2026,
      month: 7,
      status: "PUBLISHED",
      createdAt: new Date(),
      updatedAt: new Date(),
      executedAssignments: [],
      executedPreAllocations: [],
    };

    const afterCopy = {
      ...monthRecord,
      executedAssignments: [
        {
          id: "ea1",
          scheduleMonthId: "m1",
          employeeId: "emp-1",
          date: new Date("2026-07-18T00:00:00.000Z"),
          shiftCode: "T9",
          label: null,
          source: "MANUAL",
        },
      ],
      executedPreAllocations: [],
    };

    const syncMissingFromPlanned = vi.fn(async () => ({ assignments: 1, preAllocations: 0 }));
    const repairVacationConflicts = vi.fn(async () => {});
    const purgeExcludedPreAllocations = vi.fn(async () => 0);
    const findMonth = vi
      .fn()
      .mockResolvedValueOnce(monthRecord)
      .mockResolvedValueOnce(afterCopy);

    const useCase = new ExecutedScheduleUseCase(
      {
        findMonth,
        countExecutedRows: vi.fn(async () => 0),
        syncMissingFromPlanned,
        repairVacationConflicts,
        purgeExcludedPreAllocations,
      } as never,
      {
        findMonth: vi.fn(async () => ({
          status: "PUBLISHED",
          assignments: [
            {
              employeeId: "emp-1",
              date: new Date("2026-07-18T00:00:00.000Z"),
              shiftCode: "T9",
              label: null,
              source: "MANUAL",
            },
          ],
          preAllocations: [],
        })),
        ensureMonth: vi.fn(),
        listShifts: vi.fn(async () => []),
        listActiveEmployees: vi.fn(async () => [{ id: "emp-1", type: "PAO" }]),
      } as never,
      {
        getOperationalCadastrosForMonth: vi.fn(async () => []),
      } as never,
    );

    const result = await useCase.getMonth(2026, 7);

    expect(syncMissingFromPlanned).toHaveBeenCalledOnce();
    expect(result.assignments[0]?.shiftCode).toBe("T9");
  });

  it("não re-espelha da planejada após exclusão (mantém edição)", async () => {
    const monthRecord = {
      id: "m1",
      year: 2026,
      month: 7,
      status: "PUBLISHED",
      createdAt: new Date(),
      updatedAt: new Date(),
      executedAssignments: [
        {
          id: "ea1",
          scheduleMonthId: "m1",
          employeeId: "emp-1",
          date: new Date("2026-07-18T00:00:00.000Z"),
          shiftCode: "T6",
          label: null,
          source: "MANUAL",
        },
      ],
      executedPreAllocations: [],
    };

    const syncMissingFromPlanned = vi.fn(async () => ({ assignments: 0, preAllocations: 0 }));
    const purgeExcludedPreAllocations = vi.fn(async () => 0);

    const useCase = new ExecutedScheduleUseCase(
      {
        findMonth: vi.fn(async () => monthRecord),
        countExecutedRows: vi.fn(async () => 1),
        syncMissingFromPlanned,
        purgeExcludedPreAllocations,
        repairVacationConflicts: vi.fn(),
      } as never,
      {
        findMonth: vi.fn(async () => ({
          status: "PUBLISHED",
          assignments: [
            {
              employeeId: "emp-1",
              date: new Date("2026-07-18T00:00:00.000Z"),
              shiftCode: "T9",
              label: null,
              source: "MANUAL",
            },
          ],
          preAllocations: [],
        })),
        listShifts: vi.fn(async () => []),
        listActiveEmployees: vi.fn(async () => [{ id: "emp-1", type: "PAO" }]),
      } as never,
      {
        getOperationalCadastrosForMonth: vi.fn(async () => []),
      } as never,
    );

    const result = await useCase.getMonth(2026, 7);

    expect(syncMissingFromPlanned).not.toHaveBeenCalled();
    expect(purgeExcludedPreAllocations).toHaveBeenCalledOnce();
    expect(result.assignments).toHaveLength(1);
    expect(result.assignments[0]?.shiftCode).toBe("T6");
  });

  it("remirrorFromPublished limpa e recria o espelho", async () => {
    const monthRecord = {
      id: "m1",
      year: 2026,
      month: 7,
      status: "PUBLISHED",
      createdAt: new Date(),
      updatedAt: new Date(),
      executedAssignments: [],
      executedPreAllocations: [],
    };

    const clearExecutedMonth = vi.fn(async () => {});
    const syncMissingFromPlanned = vi.fn(async () => ({ assignments: 2, preAllocations: 1 }));
    const repairVacationConflicts = vi.fn(async () => {});

    const useCase = new ExecutedScheduleUseCase(
      {
        findMonth: vi.fn(async () => monthRecord),
        clearExecutedMonth,
        syncMissingFromPlanned,
        repairVacationConflicts,
      } as never,
      {
        findMonth: vi.fn(async () => ({
          status: "PUBLISHED",
          assignments: [{ employeeId: "e1", date: new Date(), shiftCode: "T9", label: null, source: "MANUAL" }],
          preAllocations: [],
        })),
        ensureMonth: vi.fn(),
        listActiveEmployees: vi.fn(async () => [{ id: "e1", type: "PAO" }]),
      } as never,
      {
        getOperationalCadastrosForMonth: vi.fn(async () => []),
      } as never,
    );

    await useCase.remirrorFromPublished(2026, 7);

    expect(clearExecutedMonth).toHaveBeenCalledWith("m1");
    expect(syncMissingFromPlanned).toHaveBeenCalledOnce();
    expect(repairVacationConflicts).toHaveBeenCalledOnce();
  });

  it("completa somente turnos ausentes sem reconstruir a realizada", async () => {
    const syncMissingShiftBearingAllocationsFromPlanned = vi.fn(async () => ({
      assignments: 3,
      preAllocations: 1,
    }));
    const useCase = new ExecutedScheduleUseCase(
      {
        findMonth: vi.fn(async () => ({ id: "m1" })),
        syncMissingShiftBearingAllocationsFromPlanned,
      } as never,
      {
        findMonth: vi.fn(async () => ({
          status: "PUBLISHED",
          assignments: [{ employeeId: "e1", date: new Date(), shiftCode: "T7", label: null, source: "GENERATOR" }],
          preAllocations: [],
        })),
        listActiveEmployees: vi.fn(async () => [{ id: "e1", type: "PAO" }]),
      } as never,
    );

    await expect(useCase.syncMissingShiftBearingAllocationsFromPublished(2026, 7)).resolves.toEqual({
      assignments: 3,
      preAllocations: 1,
    });
    expect(syncMissingShiftBearingAllocationsFromPlanned).toHaveBeenCalledOnce();
    expect(syncMissingShiftBearingAllocationsFromPlanned.mock.calls[0]?.[2]).toEqual(
      new Map([["e1", "PAO"]]),
    );
  });

  it("bloqueia escala realizada se a planejada não estiver publicada", async () => {
    const useCase = new ExecutedScheduleUseCase(
      {
        findMonth: vi.fn(),
        syncMissingFromPlanned: vi.fn(),
        repairVacationConflicts: vi.fn(),
      } as never,
      {
        findMonth: vi.fn(async () => ({
          status: "GENERATED",
          assignments: [],
          preAllocations: [],
        })),
        listShifts: vi.fn(async () => []),
        listActiveEmployees: vi.fn(async () => []),
      } as never,
      {
        getOperationalCadastrosForMonth: vi.fn(async () => []),
      } as never,
    );

    await expect(useCase.getMonth(2026, 8)).rejects.toBeInstanceOf(ScheduleNotPublishedError);
  });
});

describe("isExcludedFromExecutedMirror", () => {
  it("PAO exclui VOO/folgas/FP; APAO espelha tudo", async () => {
    const { isExcludedFromExecutedMirror } = await import(
      "../domain/schedule/operational-labels.js"
    );
    expect(isExcludedFromExecutedMirror("FOLGA AGRUPADA", "PAO")).toBe(true);
    expect(isExcludedFromExecutedMirror("FOLGA AGRUPADA", "APAO")).toBe(false);
  });
});
