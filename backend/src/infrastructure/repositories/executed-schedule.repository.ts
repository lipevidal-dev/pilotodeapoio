import { isoDateKey, toDbDate } from "../../domain/rules/date-keys.js";
import {
  manualTypeToPreallocLabel,
  type ManualAllocationType,
} from "../../domain/schedule/manual-edit-types.js";
import {
  blocksExecutedShiftMirror,
  isExcludedFromExecutedMirror,
  normalizeOperationalLabel,
} from "../../domain/schedule/operational-labels.js";
import { prisma } from "../database/prisma-client.js";

function cadastroMirrorKey(employeeId: string, date: string): string {
  return `${employeeId}|${date}`;
}

function isVacationLabel(label: string): boolean {
  const n = normalizeOperationalLabel(label).toUpperCase();
  return n.includes("FERIAS") || n.includes("FÉRIAS");
}

function isCourseLabel(label: string): boolean {
  return normalizeOperationalLabel(label).toUpperCase().includes("CURSO");
}

function isOnlineCourseLabel(label: string): boolean {
  return label.trim().toUpperCase() === "CURSO ONLINE";
}

type PlannedAssignment = {
  employeeId: string;
  date: Date;
  shiftCode: string;
  label: string | null;
  source: string;
};

type PlannedPreAllocation = {
  employeeId: string;
  date: Date;
  label: string;
  notes: string | null;
  countsAsShift: boolean;
  startTime: string | null;
  endTime: string | null;
};

type CadastroMirrorRow = {
  employeeId: string;
  date: string;
  label: string;
  notes?: string | null;
};

function shiftBlockingKeys(
  cadastroRows: CadastroMirrorRow[],
  preAllocations: PlannedPreAllocation[],
  employeeTypeById: Map<string, string>,
): Set<string> {
  const keys = new Set<string>();
  for (const row of cadastroRows) {
    if (blocksExecutedShiftMirror(row.label, employeeTypeById.get(row.employeeId))) {
      keys.add(cadastroMirrorKey(row.employeeId, row.date));
    }
  }
  for (const row of preAllocations) {
    if (blocksExecutedShiftMirror(row.label, employeeTypeById.get(row.employeeId))) {
      keys.add(cadastroMirrorKey(row.employeeId, isoDateKey(row.date)));
    }
  }
  return keys;
}

export class ExecutedScheduleRepository {
  async findMonth(year: number, month: number) {
    return prisma.scheduleMonth.findUnique({
      where: { year_month: { year, month } },
      include: {
        executedAssignments: { orderBy: { date: "asc" } },
        executedPreAllocations: { orderBy: { date: "asc" } },
      },
    });
  }

  async findMonthById(id: string) {
    return prisma.scheduleMonth.findUnique({
      where: { id },
      include: {
        executedAssignments: { orderBy: { date: "asc" } },
        executedPreAllocations: { orderBy: { date: "asc" } },
      },
    });
  }

  async countExecutedRows(scheduleMonthId: string): Promise<number> {
    const [assignments, preAllocations] = await Promise.all([
      prisma.executedScheduleAssignment.count({ where: { scheduleMonthId } }),
      prisma.executedPreAllocation.count({ where: { scheduleMonthId } }),
    ]);
    return assignments + preAllocations;
  }

  /** Zera a realizada do mês (antes de re-espelhar na publicação). */
  async clearExecutedMonth(scheduleMonthId: string): Promise<void> {
    await prisma.executedScheduleAssignment.deleteMany({ where: { scheduleMonthId } });
    await prisma.executedPreAllocation.deleteMany({ where: { scheduleMonthId } });
  }

  /**
   * Copia itens da planejada que devem aparecer na realizada e ainda não existem nela.
   * PAO: turnos, férias e itens que contam como turno. APAO: espelho integral.
   * Não remove nem substitui lançamentos existentes (incluindo trocas e edições manuais).
   */
  async syncMissingShiftBearingAllocationsFromPlanned(
    scheduleMonthId: string,
    planned: {
      assignments: PlannedAssignment[];
      preAllocations: PlannedPreAllocation[];
    },
    employeeTypeById: Map<string, string>,
  ): Promise<{ assignments: number; preAllocations: number }> {
    const [existingAssignments, existingPreAllocations] = await Promise.all([
      prisma.executedScheduleAssignment.findMany({
        where: { scheduleMonthId },
        select: { employeeId: true, date: true },
      }),
      prisma.executedPreAllocation.findMany({
        where: { scheduleMonthId },
        select: { employeeId: true, date: true },
      }),
    ]);
    const occupiedKeys = new Set([
      ...existingAssignments,
      ...existingPreAllocations,
    ].map((row) => cadastroMirrorKey(row.employeeId, isoDateKey(row.date))));
    const missingAssignments = planned.assignments.filter((row) => {
      if (!row.shiftCode?.trim()) return false;
      return !occupiedKeys.has(cadastroMirrorKey(row.employeeId, isoDateKey(row.date)));
    });

    let assignmentsCreated = 0;
    if (missingAssignments.length > 0) {
      const result = await prisma.executedScheduleAssignment.createMany({
        data: missingAssignments.map((row) => ({
          scheduleMonthId,
          employeeId: row.employeeId,
          date: row.date,
          shiftCode: row.shiftCode,
          label: row.label,
          source: row.source as "MANUAL" | "GENERATOR" | "IMPORT" | "REPAIR" | "REQUEST",
        })),
        skipDuplicates: true,
      });
      assignmentsCreated = result.count;
      for (const row of missingAssignments) {
        occupiedKeys.add(cadastroMirrorKey(row.employeeId, isoDateKey(row.date)));
      }
    }

    const preAllocationsToCopy = planned.preAllocations.filter((row) => {
      const isApao = employeeTypeById.get(row.employeeId)?.toUpperCase() === "APAO";
      if (!isApao && !row.countsAsShift && !isVacationLabel(row.label)) return false;
      return !occupiedKeys.has(cadastroMirrorKey(row.employeeId, isoDateKey(row.date)));
    });
    let preAllocationsCreated = 0;
    if (preAllocationsToCopy.length > 0) {
      const result = await prisma.executedPreAllocation.createMany({
        data: preAllocationsToCopy.map((row) => ({
          scheduleMonthId,
          employeeId: row.employeeId,
          date: row.date,
          label: row.label,
          notes: row.notes,
          countsAsShift: row.countsAsShift,
          startTime: row.startTime,
          endTime: row.endTime,
        })),
        skipDuplicates: true,
      });
      preAllocationsCreated = result.count;
    }

    return { assignments: assignmentsCreated, preAllocations: preAllocationsCreated };
  }

  /** Remove VOO/FOLGA/FP do espelho PAO; APAO mantém espelho integral. */
  async purgeExcludedPreAllocations(
    scheduleMonthId: string,
    employeeTypeById: Map<string, string>,
  ): Promise<number> {
    const rows = await prisma.executedPreAllocation.findMany({
      where: { scheduleMonthId },
      select: { id: true, label: true, employeeId: true },
    });
    const ids = rows
      .filter((row) =>
        isExcludedFromExecutedMirror(row.label, employeeTypeById.get(row.employeeId)),
      )
      .map((row) => row.id);
    if (ids.length === 0) return 0;
    const result = await prisma.executedPreAllocation.deleteMany({ where: { id: { in: ids } } });
    return result.count;
  }

  /** Espelha a publicada: PAO sem VOO/folgas/FP; APAO integral. */
  async syncMissingFromPlanned(
    scheduleMonthId: string,
    planned: {
      assignments: PlannedAssignment[];
      preAllocations: PlannedPreAllocation[];
    },
    cadastroRows: CadastroMirrorRow[],
    employeeTypeById: Map<string, string> = new Map(),
  ): Promise<{ assignments: number; preAllocations: number }> {
    await this.purgeExcludedPreAllocations(scheduleMonthId, employeeTypeById);

    const blockingKeys = shiftBlockingKeys(
      cadastroRows,
      planned.preAllocations,
      employeeTypeById,
    );

    const [existingAssignments, existingPreAllocs] = await Promise.all([
      prisma.executedScheduleAssignment.findMany({
        where: { scheduleMonthId },
        select: { employeeId: true, date: true },
      }),
      prisma.executedPreAllocation.findMany({
        where: { scheduleMonthId },
        select: { employeeId: true, date: true },
      }),
    ]);

    const assignmentKeys = new Set(
      existingAssignments.map((row) => cadastroMirrorKey(row.employeeId, isoDateKey(row.date))),
    );
    const preAllocKeys = new Set(
      existingPreAllocs.map((row) => cadastroMirrorKey(row.employeeId, isoDateKey(row.date))),
    );
    const uncountedPaoCourseKeys = new Set(
      planned.preAllocations
        .filter(
          (row) =>
            employeeTypeById.get(row.employeeId)?.toUpperCase() !== "APAO" &&
            isCourseLabel(row.label) &&
            !row.countsAsShift,
        )
        .map((row) => cadastroMirrorKey(row.employeeId, isoDateKey(row.date))),
    );

    const assignmentsToCopy = planned.assignments.filter((row) => {
      const key = cadastroMirrorKey(row.employeeId, isoDateKey(row.date));
      if (assignmentKeys.has(key) || preAllocKeys.has(key)) return false;
      if (blockingKeys.has(key)) return false;
      return Boolean(row.shiftCode?.trim());
    });

    let assignmentsCreated = 0;
    if (assignmentsToCopy.length > 0) {
      const result = await prisma.executedScheduleAssignment.createMany({
        data: assignmentsToCopy.map((row) => ({
          scheduleMonthId,
          employeeId: row.employeeId,
          date: row.date,
          shiftCode: row.shiftCode,
          label: row.label,
          source: row.source as "MANUAL" | "GENERATOR" | "IMPORT" | "REPAIR" | "REQUEST",
        })),
        skipDuplicates: true,
      });
      assignmentsCreated = result.count;
      for (const row of assignmentsToCopy) {
        assignmentKeys.add(cadastroMirrorKey(row.employeeId, isoDateKey(row.date)));
      }
    }

    const preAllocCandidates: Array<{
      employeeId: string;
      date: Date;
      label: string;
      notes: string | null;
      countsAsShift: boolean;
      startTime: string | null;
      endTime: string | null;
    }> = [];

    for (const row of planned.preAllocations) {
      if (isOnlineCourseLabel(row.label)) continue;
      if (isExcludedFromExecutedMirror(row.label, employeeTypeById.get(row.employeeId))) continue;
      const key = cadastroMirrorKey(row.employeeId, isoDateKey(row.date));
      if (uncountedPaoCourseKeys.has(key)) continue;
      if (assignmentKeys.has(key) || preAllocKeys.has(key)) continue;
      preAllocCandidates.push({
        employeeId: row.employeeId,
        date: row.date,
        label: row.label,
        notes: row.notes,
        countsAsShift: row.countsAsShift,
        startTime: row.startTime,
        endTime: row.endTime,
      });
      preAllocKeys.add(key);
    }

    for (const row of cadastroRows) {
      if (isOnlineCourseLabel(row.label)) continue;
      if (isExcludedFromExecutedMirror(row.label, employeeTypeById.get(row.employeeId))) continue;
      const key = cadastroMirrorKey(row.employeeId, row.date);
      if (uncountedPaoCourseKeys.has(key)) continue;
      if (assignmentKeys.has(key) || preAllocKeys.has(key)) continue;
      preAllocCandidates.push({
        employeeId: row.employeeId,
        date: toDbDate(row.date),
        label: row.label,
        notes: row.notes ?? "espelho-planejada",
        countsAsShift: false,
        startTime: null,
        endTime: null,
      });
      preAllocKeys.add(key);
    }

    let preAllocationsCreated = 0;
    if (preAllocCandidates.length > 0) {
      const result = await prisma.executedPreAllocation.createMany({
        data: preAllocCandidates.map((row) => ({
          scheduleMonthId,
          employeeId: row.employeeId,
          date: row.date,
          label: row.label,
          notes: row.notes,
          countsAsShift: row.countsAsShift,
          startTime: row.startTime,
          endTime: row.endTime,
        })),
        skipDuplicates: true,
      });
      preAllocationsCreated = result.count;
    }

    return { assignments: assignmentsCreated, preAllocations: preAllocationsCreated };
  }

  async copyFromPlanned(
    scheduleMonthId: string,
    planned: {
      assignments: PlannedAssignment[];
      preAllocations: PlannedPreAllocation[];
    },
    cadastroRows: CadastroMirrorRow[],
    employeeTypeById: Map<string, string> = new Map(),
  ) {
    await this.syncMissingFromPlanned(scheduleMonthId, planned, cadastroRows, employeeTypeById);
  }

  /** Repara meses já inicializados: turno gerado cobrindo dia de férias. */
  async repairVacationConflicts(
    scheduleMonthId: string,
    cadastroRows: Array<{ employeeId: string; date: string; label: string; notes?: string | null }>,
  ) {
    for (const row of cadastroRows) {
      if (!isVacationLabel(row.label)) continue;

      const dbDate = toDbDate(row.date);
      const [assignment, preAlloc] = await Promise.all([
        prisma.executedScheduleAssignment.findUnique({
          where: {
            scheduleMonthId_employeeId_date: {
              scheduleMonthId,
              employeeId: row.employeeId,
              date: dbDate,
            },
          },
        }),
        prisma.executedPreAllocation.findUnique({
          where: {
            scheduleMonthId_employeeId_date: {
              scheduleMonthId,
              employeeId: row.employeeId,
              date: dbDate,
            },
          },
        }),
      ]);

      if (preAlloc && isVacationLabel(preAlloc.label)) continue;
      if (!assignment || assignment.source === "MANUAL") continue;

      await prisma.executedScheduleAssignment.deleteMany({
        where: { scheduleMonthId, employeeId: row.employeeId, date: dbDate },
      });
      await prisma.executedPreAllocation.upsert({
        where: {
          scheduleMonthId_employeeId_date: {
            scheduleMonthId,
            employeeId: row.employeeId,
            date: dbDate,
          },
        },
        create: {
          scheduleMonthId,
          employeeId: row.employeeId,
          date: dbDate,
          label: row.label,
          notes: row.notes ?? "espelho-planejada",
        },
        update: {
          label: row.label,
          notes: row.notes ?? "espelho-planejada",
        },
      });
    }
  }
}

export class ExecutedScheduleEditRepository {
  async findMonthById(id: string) {
    return prisma.scheduleMonth.findUnique({
      where: { id },
      include: {
        executedAssignments: {
          include: { employee: { include: { role: true } } },
          orderBy: { date: "asc" },
        },
        executedPreAllocations: {
          include: { employee: { include: { role: true } } },
          orderBy: { date: "asc" },
        },
      },
    });
  }

  async upsertShiftAssignment(
    scheduleMonthId: string,
    employeeId: string,
    date: string,
    shiftCode: string,
  ) {
    await prisma.executedPreAllocation.deleteMany({
      where: { scheduleMonthId, employeeId, date: toDbDate(date) },
    });
    return prisma.executedScheduleAssignment.upsert({
      where: {
        scheduleMonthId_employeeId_date: {
          scheduleMonthId,
          employeeId,
          date: toDbDate(date),
        },
      },
      create: {
        scheduleMonthId,
        employeeId,
        date: toDbDate(date),
        shiftCode,
        source: "MANUAL",
      },
      update: {
        shiftCode,
        label: null,
        source: "MANUAL",
      },
      include: { employee: true },
    });
  }

  async upsertPreAllocation(
    scheduleMonthId: string,
    employeeId: string,
    date: string,
    label: string,
    notes?: string | null,
    countsAsShift = false,
  ) {
    await prisma.executedScheduleAssignment.deleteMany({
      where: { scheduleMonthId, employeeId, date: toDbDate(date) },
    });
    return prisma.executedPreAllocation.upsert({
      where: {
        scheduleMonthId_employeeId_date: {
          scheduleMonthId,
          employeeId,
          date: toDbDate(date),
        },
      },
      create: {
        scheduleMonthId,
        employeeId,
        date: toDbDate(date),
        label,
        notes: notes ?? null,
        countsAsShift,
      },
      update: { label, notes: notes ?? null, countsAsShift },
      include: { employee: true },
    });
  }

  async clearDay(scheduleMonthId: string, employeeId: string, date: string) {
    await prisma.executedScheduleAssignment.deleteMany({
      where: { scheduleMonthId, employeeId, date: toDbDate(date) },
    });
    await prisma.executedPreAllocation.deleteMany({
      where: { scheduleMonthId, employeeId, date: toDbDate(date) },
    });
  }

  async applyAllocationType(
    scheduleMonthId: string,
    employeeId: string,
    date: string,
    type: ManualAllocationType,
    notes?: string,
    countsAsShift?: boolean,
  ) {
    if (type === "CLEAR") {
      await this.clearDay(scheduleMonthId, employeeId, date);
      return null;
    }
    const preLabel = manualTypeToPreallocLabel(type);
    if (preLabel) {
      return this.upsertPreAllocation(
        scheduleMonthId,
        employeeId,
        date,
        preLabel,
        notes ?? "escala-realizada",
        type === "CURSO" && countsAsShift === true,
      );
    }
    return this.upsertShiftAssignment(scheduleMonthId, employeeId, date, type);
  }

  async readDayType(
    scheduleMonthId: string,
    employeeId: string,
    date: string,
  ): Promise<ManualAllocationType | null> {
    const dbDate = toDbDate(date);
    const [assignment, preAlloc] = await Promise.all([
      prisma.executedScheduleAssignment.findUnique({
        where: {
          scheduleMonthId_employeeId_date: { scheduleMonthId, employeeId, date: dbDate },
        },
      }),
      prisma.executedPreAllocation.findUnique({
        where: {
          scheduleMonthId_employeeId_date: { scheduleMonthId, employeeId, date: dbDate },
        },
      }),
    ]);

    if (preAlloc?.label) {
      const n = preAlloc.label.toUpperCase();
      if (n.includes("VOO")) return "VOO";
      if (n === "ND") return "ND";
      if (n.includes("FOLGA PEDIDA") || n === "FP") return "FP";
      if (n === "FOLGA SOCIAL" || n === "FS") return "FS";
      if (n === "FOLGA AGRUPADA" || n === "FA") return "FA";
      if (n === "FOLGA") return "FOLGA";
      if (n.includes("SIMULADOR")) return "SIMULADOR";
      if (n.includes("CURSO")) return "CURSO";
      if (n === "CMA") return "CMA";
      if (n === "OUTRO") return "OUTRO";
      if (n === "REUNIÃO DE ASSUNTOS") return "REUNIAO_ASSUNTOS";
      if (n.includes("FERIAS") || n.includes("FÉRIAS")) return "FP";
    }

    if (assignment?.shiftCode) {
      return assignment.shiftCode as ManualAllocationType;
    }

    return null;
  }
}
