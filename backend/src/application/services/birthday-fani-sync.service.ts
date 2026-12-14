import { addDays, iterDays } from "../../domain/rules/dates.js";
import { birthdayInMonth, FANI_LABEL } from "../../domain/rules/birthday.js";
import { isoDateKey } from "../../domain/rules/date-keys.js";
import {
  isAutoBirthdayFaniNote,
  planBirthdayFaniForMonth,
} from "../../domain/schedule/birthday-fani-plan.js";
import { normalizeOperationalLabel } from "../../domain/schedule/operational-labels.js";
import { calendarRepository } from "../../infrastructure/repositories/calendar.repository.js";
import { PreAllocationRepository } from "../../infrastructure/repositories/pre-allocation.repository.js";
import { ScheduleRepository } from "../../infrastructure/repositories/schedule.repository.js";
import { prisma } from "../../infrastructure/database/prisma-client.js";

function toDbDate(iso: string): Date {
  return new Date(`${iso}T12:00:00.000Z`);
}

function isFaniLabel(label: string): boolean {
  const upper = normalizeOperationalLabel(label).toUpperCase();
  return upper === FANI_LABEL.toUpperCase() || upper === "FANI";
}

export class BirthdayFaniSyncService {
  constructor(
    private readonly scheduleRepo = new ScheduleRepository(),
    private readonly preAllocRepo = new PreAllocationRepository(),
    private readonly calendarRepo = calendarRepository,
  ) {}

  async syncForEmployee(employeeId: string, birthDate: string | null): Promise<void> {
    const months = await prisma.scheduleMonth.findMany({
      select: { id: true, year: true, month: true, status: true },
      orderBy: [{ year: "asc" }, { month: "asc" }],
    });

    const now = new Date();
    const currentYear = now.getFullYear();
    const yearsToEnsure = new Set([currentYear - 1, currentYear, currentYear + 1]);
    for (const m of months) yearsToEnsure.add(m.year);

    if (birthDate) {
      const [, birthMonthStr] = isoDateKey(birthDate).split("-");
      const birthMonth = Number(birthMonthStr);
      for (const year of yearsToEnsure) {
        await this.scheduleRepo.ensureMonth(year, birthMonth);
        const faniDay = birthdayInMonth(birthDate, year, birthMonth);
        if (faniDay) {
          const next = addDays(faniDay, 1);
          const [, nextMo] = next.split("-");
          const nextMonth = Number(nextMo);
          if (nextMonth !== birthMonth) {
            await this.scheduleRepo.ensureMonth(year, nextMonth);
          }
        }
      }
    }

    const allMonths = await prisma.scheduleMonth.findMany({
      select: { id: true, year: true, month: true, status: true },
      orderBy: [{ year: "asc" }, { month: "asc" }],
    });

    for (const month of allMonths) {
      if (month.status === "PUBLISHED" || month.status === "ARCHIVED") continue;
      await this.syncEmployeeMonth(employeeId, birthDate, month.id, month.year, month.month);
    }
  }

  private async syncEmployeeMonth(
    employeeId: string,
    birthDate: string | null,
    scheduleMonthId: string,
    year: number,
    month: number,
  ): Promise<void> {
    const record = await this.scheduleRepo.findMonth(year, month);
    const preAllocations = (record?.preAllocations ?? []).filter((p) => p.employeeId === employeeId);

    const autoRows = preAllocations.filter((p) => isAutoBirthdayFaniNote(p.notes));
    if (!birthDate) {
      if (autoRows.length > 0) {
        await this.preAllocRepo.deleteMany(autoRows.map((r) => r.id));
      }
      return;
    }

    const blocksByDate = await this.loadBlocksForEmployee(employeeId, year, month, preAllocations);

    const prevMonth = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
    const prevMonthFani = birthdayInMonth(birthDate, prevMonth.year, prevMonth.month);
    const lastDayPrevMonth = iterDays(prevMonth.year, prevMonth.month).at(-1);
    const prevMonthFaniDate =
      prevMonthFani && lastDayPrevMonth && prevMonthFani === lastDayPrevMonth ? prevMonthFani : null;

    const planned = planBirthdayFaniForMonth({
      birthDate,
      year,
      month,
      blocksByDate,
      prevMonthFaniDate,
    });

    const plannedKeys = new Set(planned.map((r) => `${r.date}|${r.label}`));

    for (const row of autoRows) {
      const dateKey = isoDateKey(row.date);
      const label = normalizeOperationalLabel(row.label);
      const key = `${dateKey}|${label}`;
      if (!plannedKeys.has(key)) {
        await this.preAllocRepo.delete(row.id);
      }
    }

    const refreshed = await this.scheduleRepo.findMonth(year, month);
    const existingByDate = new Map(
      (refreshed?.preAllocations ?? [])
        .filter((p) => p.employeeId === employeeId)
        .map((p) => [isoDateKey(p.date), p]),
    );

    for (const row of planned) {
      const existing = existingByDate.get(row.date);
      if (existing) {
        const existingLabel = normalizeOperationalLabel(existing.label);
        if (
          existingLabel === row.label ||
          (row.label === FANI_LABEL && isFaniLabel(existingLabel))
        ) {
          if (isAutoBirthdayFaniNote(existing.notes) && existing.notes !== row.notes) {
            await prisma.preAllocation.update({
              where: { id: existing.id },
              data: { notes: row.notes },
            });
          }
          continue;
        }
        if (!isAutoBirthdayFaniNote(existing.notes)) continue;
      }

      await this.preAllocRepo.create({
        scheduleMonthId,
        employeeId,
        date: toDbDate(row.date),
        label: row.label,
        notes: row.notes,
      });
    }
  }

  private async loadBlocksForEmployee(
    employeeId: string,
    year: number,
    month: number,
    preAllocations: Array<{ date: Date; label: string; notes: string | null }>,
  ): Promise<Map<string, string>> {
    const blocks = new Map<string, string>();

    for (const p of preAllocations) {
      if (isAutoBirthdayFaniNote(p.notes)) continue;
      blocks.set(isoDateKey(p.date), normalizeOperationalLabel(p.label));
    }

    const [vacationDays, approvedDayOff, flightDays] = await Promise.all([
      this.calendarRepo.listVacationDaysForMonth(year, month),
      this.calendarRepo.listApprovedDayOffForMonth(year, month),
      this.calendarRepo.listFlightDaysForMonth(year, month),
    ]);

    for (const v of vacationDays) {
      if (v.employeeUuid !== employeeId) continue;
      blocks.set(v.date, "FÉRIAS");
    }
    for (const o of approvedDayOff) {
      if (o.employeeUuid !== employeeId) continue;
      blocks.set(o.date, "FOLGA PEDIDA");
    }
    for (const f of flightDays) {
      if (f.employeeUuid !== employeeId) continue;
      blocks.set(f.date, "VOO");
    }

    const record = await this.scheduleRepo.findMonth(year, month);
    for (const a of record?.assignments ?? []) {
      if (a.employeeId !== employeeId) continue;
      blocks.set(isoDateKey(a.date), a.shiftCode);
    }

    return blocks;
  }
}

export const birthdayFaniSyncService = new BirthdayFaniSyncService();
