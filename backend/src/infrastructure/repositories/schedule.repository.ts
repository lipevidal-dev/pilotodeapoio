import type { RuleSeverity } from "@prisma/client";
import { compareEmployeesBySeniority } from "../../domain/employee/seniority.js";
import type { ShiftRestrictionRow } from "../../domain/schedule/generation-types.js";
import {
  allocationsFromDb,
  assignmentsFromDb,
  filterHistoryByLookback,
  lookbackStartDate,
  mergeCrossMonthAllocations,
  type CrossMonthHistory,
} from "../../domain/schedule/cross-month-history.js";
import {
  clearablePreAllocationWhere,
} from "../../domain/schedule/clear-generated-policy.js";
import { REGENERATION_CLEAR_LABELS } from "../../domain/schedule/operational-labels.js";
import { iterDays, addDays } from "../../domain/rules/dates.js";
import { isoDateKey, toDbDate } from "../../domain/rules/date-keys.js";
import { buildCrossMonthContinuationsFromMonthEnd } from "../../domain/schedule/clean-engine/clean-cross-month-continuity.js";
import { prisma } from "../database/prisma-client.js";
export class ScheduleRepository {
  async findMonth(year: number, month: number) {
    return prisma.scheduleMonth.findUnique({
      where: { year_month: { year, month } },
      include: {
        // Sem employee aninhado: roster vem de listActiveEmployees (payload bem menor).
        assignments: { orderBy: { date: "asc" } },
        preAllocations: { orderBy: { date: "asc" } },
        ruleViolations: { orderBy: { createdAt: "desc" } },
      },
    });
  }

  async findMonthById(id: string) {
    return prisma.scheduleMonth.findUnique({
      where: { id },
      include: {
        assignments: { orderBy: { date: "asc" } },
        preAllocations: { orderBy: { date: "asc" } },
        ruleViolations: { orderBy: { createdAt: "desc" } },
      },
    });
  }

  async findPublishedMonth(year: number, month: number) {
    return prisma.scheduleMonth.findFirst({
      where: { year, month, status: "PUBLISHED" },
      include: {
        assignments: { orderBy: { date: "asc" } },
        preAllocations: { orderBy: { date: "asc" } },
      },
    });
  }

  async ensureMonth(year: number, month: number) {
    return prisma.scheduleMonth.upsert({
      where: { year_month: { year, month } },
      create: { year, month },
      update: {},
    });
  }

  async upsertGeneratedMonth(year: number, month: number) {
    return prisma.scheduleMonth.upsert({
      where: { year_month: { year, month } },
      create: { year, month, status: "GENERATED" },
      update: { status: "GENERATED" },
    });
  }

  async publishMonth(id: string) {
    return prisma.scheduleMonth.update({
      where: { id },
      data: { status: "PUBLISHED" },
    });
  }

  async unpublishMonth(id: string) {
    const record = await prisma.scheduleMonth.findUnique({
      where: { id },
      include: { _count: { select: { assignments: true } } },
    });
    if (!record) {
      throw new Error(`ScheduleMonth ${id} não encontrado`);
    }
    const nextStatus = record._count.assignments > 0 ? "GENERATED" : "DRAFT";
    return prisma.scheduleMonth.update({
      where: { id },
      data: { status: nextStatus },
    });
  }

  async clearForRegeneration(scheduleMonthId: string, manualScheduleOnlyEmployeeIds: string[] = []) {
    // A escala de quem foi marcado como manual não pode ser regravada pelo motor.
    // Se o perfil foi alterado depois de uma geração, os turnos gerados antigos ainda
    // são removidos; somente lançamentos MANUAL permanecem.
    await prisma.scheduleAssignment.deleteMany({
      where:
        manualScheduleOnlyEmployeeIds.length === 0
          ? { scheduleMonthId }
          : {
              scheduleMonthId,
              OR: [
                { employeeId: { notIn: manualScheduleOnlyEmployeeIds } },
                { source: "GENERATOR" },
              ],
            },
    });
    await prisma.preAllocation.deleteMany({
      where: {
        ...clearablePreAllocationWhere(scheduleMonthId, [...REGENERATION_CLEAR_LABELS]),
        ...(manualScheduleOnlyEmployeeIds.length > 0
          ? { employeeId: { notIn: manualScheduleOnlyEmployeeIds } }
          : {}),
      },
    });
  }

  async clearApaoGeneratedData(scheduleMonthId: string, apaoEmployeeIds: string[]) {
    if (apaoEmployeeIds.length === 0) return;
    await prisma.scheduleAssignment.deleteMany({
      where: { scheduleMonthId, employeeId: { in: apaoEmployeeIds } },
    });
    await prisma.preAllocation.deleteMany({
      where: {
        ...clearablePreAllocationWhere(scheduleMonthId, ["FOLGA AGRUPADA", "FOLGA"]),
        employeeId: { in: apaoEmployeeIds },
      },
    });
  }

  async clearGeneratedData(scheduleMonthId: string) {
    const month = await prisma.scheduleMonth.findUnique({ where: { id: scheduleMonthId } });
    if (!month) {
      throw new Error(`ScheduleMonth ${scheduleMonthId} não encontrado`);
    }

    const days = iterDays(month.year, month.month);
    const start = toDbDate(days[0]!);
    const end = toDbDate(days[days.length - 1]!);

    // Somente pré-alocações geradas pelo motor — cadastros manuais (FP, sim, curso, etc.) permanecem
    await prisma.preAllocation.deleteMany({
      where: clearablePreAllocationWhere(scheduleMonthId),
    });

    // Voos gerados automaticamente — voos manuais (cadastro operacional) permanecem
    await prisma.flightAssignment.deleteMany({
      where: {
        date: { gte: start, lte: end },
        source: "GENERATOR",
      },
    });

    await prisma.scheduleAssignment.deleteMany({ where: { scheduleMonthId } });

    await prisma.ruleViolation.deleteMany({ where: { scheduleMonthId } });

    return prisma.scheduleMonth.update({
      where: { id: scheduleMonthId },
      data: { status: "DRAFT" },
    });
  }

  async saveAssignments(
    scheduleMonthId: string,
    rows: Array<{ employeeUuid: string; date: string; shiftCode: string }>,
  ) {
    if (rows.length === 0) return;
    await prisma.scheduleAssignment.createMany({
      data: rows.map((r) => ({
        scheduleMonthId,
        employeeId: r.employeeUuid,
        date: toDbDate(r.date),
        shiftCode: r.shiftCode,
        source: "GENERATOR",
      })),
    });
  }

  async saveGeneratedPreAllocations(
    scheduleMonthId: string,
    rows: Array<{ employeeUuid: string; date: string; label: string }>,
    skipKeys: Set<string>,
  ) {
    const toCreate = rows.filter((r) => {
      const key = `${r.employeeUuid}|${r.date}`;
      return !skipKeys.has(key);
    });
    if (toCreate.length === 0) return;
    await prisma.preAllocation.createMany({
      data: toCreate.map((r) => ({
        scheduleMonthId,
        employeeId: r.employeeUuid,
        date: toDbDate(r.date),
        label: r.label,
      })),
      skipDuplicates: true,
    });
  }

  async listShifts(activeOnly = false) {
    return prisma.shift.findMany({
      where: activeOnly ? { active: true } : undefined,
      orderBy: [{ displayOrder: "asc" }, { code: "asc" }],
    });
  }

  async listActiveEmployees(year?: number, month?: number) {
    const where = year !== undefined && month !== undefined
      ? {
          OR: [
            { active: true },
            // A inativação passa a valer no mês informado (não no dia corrente).
            // Para montar o mês anterior, aceitamos datas a partir do primeiro
            // dia do mês seguinte; no próprio mês da inativação o funcionário
            // já não entra no roster.
            { active: false, inactiveAt: { gte: new Date(Date.UTC(year, month, 1)) } },
          ],
        }
      : { active: true };
    const rows = await prisma.employee.findMany({
      where,
      include: { role: true },
    });
    return [...rows].sort(compareEmployeesBySeniority);
  }

  async listRoles(activeOnly = true) {
    return prisma.role.findMany({
      where: activeOnly ? { active: true } : undefined,
      orderBy: [{ displayOrder: "asc" }, { code: "asc" }],
    });
  }

  /** Restrições permanentes de turno por funcionário (cadastro Funcionários). */
  async listShiftRestrictionsForMonth(_year: number, _month: number): Promise<ShiftRestrictionRow[]> {
    const rows = await prisma.employeeShiftRestriction.findMany({
      include: { shift: { select: { code: true } } },
    });
    return rows.map((r) => ({
      employeeUuid: r.employeeId,
      shiftCode: r.shift.code.toUpperCase(),
    }));
  }

  /** Preferências permanentes de turno por funcionário (cadastro Funcionários). */
  async listPreferredShiftsForMonth(year: number, month: number): Promise<import("../../domain/schedule/generation-types.js").PreferredShiftRow[]> {
    const [permanent, monthly] = await Promise.all([
      prisma.employeePreferredShift.findMany({
        include: { shift: { select: { code: true } } },
      }),
      prisma.employeeMonthlyShiftPreference.findMany({
        where: { year, month, priority: 1 },
        include: { shift: { select: { code: true } } },
      }),
    ]);

    const monthlyByEmployee = new Set(monthly.map((row) => row.employeeId));
    const rows: import("../../domain/schedule/generation-types.js").PreferredShiftRow[] = monthly.map((row) => ({
      employeeUuid: row.employeeId,
      shiftCode: row.shift.code.toUpperCase(),
    }));

    for (const row of permanent) {
      if (monthlyByEmployee.has(row.employeeId)) continue;
      rows.push({
        employeeUuid: row.employeeId,
        shiftCode: row.shift.code.toUpperCase(),
      });
    }

    return rows;
  }

  /** Turno em dias específicos — cadastro Funcionários. */
  async listSpecificShiftDayPreferencesForMonth(
    _year: number,
    _month: number,
  ): Promise<import("../../domain/schedule/generation-types.js").SpecificShiftDayPreferenceRow[]> {
    const rows = await prisma.employeeSpecificShiftRequest.findMany({
      include: { shift: { select: { code: true } } },
    });
    return rows.map((r) => ({
      employeeUuid: r.employeeId,
      shiftCode: r.shift.code.toUpperCase(),
      year: r.year,
      month: r.month,
      dayOfMonth: r.dayOfMonth,
      weekday: r.weekday,
    }));
  }

  /** Dias do mês em que funcionários não devem receber voo. */
  async listNoFlightDatesForMonth(year: number, month: number) {
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 0));
    const rows = await prisma.employeeFlightRestriction.findMany({
      where: { date: { gte: start, lte: end } },
      select: { employeeId: true, date: true },
      orderBy: [{ employeeId: "asc" }, { date: "asc" }],
    });
    return rows.map((r) => ({
      employeeUuid: r.employeeId,
      date: isoDateKey(r.date),
    }));
  }

  /** Histórico operacional do mês anterior (últimos 15 dias) para continuidade. */
  async loadCrossMonthHistory(year: number, month: number): Promise<CrossMonthHistory> {
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;

    const prev = await prisma.scheduleMonth.findUnique({
      where: { year_month: { year: prevYear, month: prevMonth } },
      include: {
        assignments: { orderBy: { date: "asc" } },
        preAllocations: { orderBy: { date: "asc" } },
      },
    });

    let assignments = prev
      ? filterHistoryByLookback(assignmentsFromDb(prev.assignments), year, month)
      : [];
    let allocations = prev
      ? filterHistoryByLookback(allocationsFromDb(prev.preAllocations), year, month)
      : [];

    const calendarAllocations = await this.loadCalendarCrossMonthAllocations(year, month);
    allocations = mergeCrossMonthAllocations(allocations, calendarAllocations);

    return { assignments, allocations };
  }

  /** Voos cadastrados no calendário do mês anterior (não duplicar preAllocations). */
  private async loadCalendarCrossMonthAllocations(
    targetYear: number,
    targetMonth: number,
  ): Promise<CrossMonthHistory["allocations"]> {
    const lookbackStart = lookbackStartDate(targetYear, targetMonth);
    const monthStart = iterDays(targetYear, targetMonth)[0];
    const start = toDbDate(lookbackStart);
    const end = toDbDate(addDays(monthStart, -1));

    const flights = await prisma.flightAssignment.findMany({
      where: { date: { gte: start, lte: end } },
      select: { employeeId: true, date: true },
      orderBy: { date: "asc" },
    });

    return flights.map((row) => ({
      employeeUuid: row.employeeId,
      date: isoDateKey(row.date),
      label: "VOO",
    }));
  }

  async saveViolations(
    scheduleMonthId: string,
    violations: Array<{
      severity: RuleSeverity;
      ruleCode: string;
      message: string;
      date?: string;
      employeeId?: string;
    }>,
  ) {
    await prisma.ruleViolation.deleteMany({ where: { scheduleMonthId } });
    if (violations.length === 0) return [];
    return prisma.ruleViolation.createMany({
      data: violations.map((v) => ({
        scheduleMonthId,
        severity: v.severity,
        ruleCode: v.ruleCode,
        message: v.message,
        date: v.date ?? null,
        employeeId: v.employeeId ?? null,
      })),
    });
  }

  /**
   * Persiste (ou limpa) pré-alocações fixas de continuidade no mês seguinte.
   * Sempre remove o marker antigo — lista vazia = mês seguinte sem spill deste mês.
   */
  async saveCrossMonthContinuations(
    fromYear: number,
    fromMonth: number,
    rows: Array<{ employeeUuid: string; date: string; label: string }>,
  ) {
    const nextMonth = fromMonth === 12 ? 1 : fromMonth + 1;
    const nextYear = fromMonth === 12 ? fromYear + 1 : fromYear;
    const marker = `cross-month:${fromYear}-${fromMonth}`;

    const monthRecord = await this.ensureMonth(nextYear, nextMonth);

    await prisma.preAllocation.deleteMany({
      where: {
        scheduleMonthId: monthRecord.id,
        notes: marker,
      },
    });

    if (rows.length === 0) return;

    await prisma.preAllocation.createMany({
      data: rows.map((r) => ({
        scheduleMonthId: monthRecord.id,
        employeeId: r.employeeUuid,
        date: toDbDate(r.date),
        label: r.label,
        notes: marker,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Recalcula continuidade T8/ND e folga 6x1 a partir do mês persistido e grava
   * no mês seguinte (ex.: após publicar setembro → ND/FOLGA no dia 1 de outubro).
   */
  async syncCrossMonthContinuationsFromMonth(year: number, month: number): Promise<number> {
    const record = await this.findMonth(year, month);
    if (!record) return 0;

    const employeeIds = [
      ...new Set([
        ...record.assignments.map((a) => a.employeeId),
        ...record.preAllocations.map((p) => p.employeeId),
      ]),
    ];
    if (employeeIds.length === 0) {
      await this.saveCrossMonthContinuations(year, month, []);
      return 0;
    }

    const employees = await prisma.employee.findMany({
      where: { id: { in: employeeIds } },
      select: { id: true, type: true },
    });

    const rows = buildCrossMonthContinuationsFromMonthEnd({
      year,
      month,
      employees: employees.map((e) => ({ uuid: e.id, role: e.type })),
      assignments: record.assignments
        .filter((a) => a.shiftCode)
        .map((a) => ({
          employeeUuid: a.employeeId,
          date: isoDateKey(a.date),
          shiftCode: a.shiftCode!,
        })),
      blocks: record.preAllocations.map((p) => ({
        employeeUuid: p.employeeId,
        date: isoDateKey(p.date),
        label: p.label,
      })),
    });

    await this.saveCrossMonthContinuations(year, month, rows);
    return rows.length;
  }
}
