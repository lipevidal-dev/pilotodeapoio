import { addDays, iterDays } from "../../domain/rules/dates.js";
import { isoDateKey, toDbDate } from "../../domain/rules/date-keys.js";
import { vacationDaysInMonth } from "../../domain/rules/vacation-dates.js";
import { prisma } from "../database/prisma-client.js";

export class CalendarRepository {
  async listVacationDaysForMonth(year: number, month: number) {
    const days = iterDays(year, month);
    const start = toDbDate(days[0]);
    const end = toDbDate(days[days.length - 1]);
    const rows = await prisma.vacation.findMany({
      where: {
        status: "APPROVED",
        startDate: { lte: end },
        endDate: { gte: start },
      },
      include: { employee: true },
    });

    return vacationDaysInMonth(rows, year, month);
  }

  async listPendingVacationDaysForMonth(year: number, month: number) {
    const days = iterDays(year, month);
    const start = toDbDate(days[0]);
    const end = toDbDate(days[days.length - 1]);
    const rows = await prisma.vacation.findMany({
      where: {
        status: "PENDING",
        startDate: { lte: end },
        endDate: { gte: start },
      },
    });

    const out: Array<{ id: string; employeeUuid: string; date: string; notes?: string }> = [];
    for (const vacation of rows) {
      const daysInMonth = vacationDaysInMonth([vacation], year, month);
      for (const day of daysInMonth) {
        out.push({
          id: vacation.id,
          employeeUuid: day.employeeUuid,
          date: day.date,
          notes: vacation.notes ?? undefined,
        });
      }
    }
    return out;
  }

  async listApprovedDayOffForMonth(year: number, month: number) {
    const days = iterDays(year, month);
    const start = toDbDate(days[0]);
    const end = toDbDate(days[days.length - 1]);
    const rows = await prisma.requestedDayOff.findMany({
      where: {
        status: "APPROVED",
        date: { gte: start, lte: end },
      },
    });

    return rows.map((r) => ({
      employeeUuid: r.employeeId,
      date: isoDateKey(r.date),
    }));
  }

  async listPendingDayOffForMonth(year: number, month: number) {
    const days = iterDays(year, month);
    const start = toDbDate(days[0]);
    const end = toDbDate(days[days.length - 1]);
    const rows = await prisma.requestedDayOff.findMany({
      where: {
        status: "PENDING",
        date: { gte: start, lte: end },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      employeeUuid: r.employeeId,
      date: isoDateKey(r.date),
      notes: r.notes ?? undefined,
    }));
  }

  /** Folga de retorno no 1º dia do mês quando férias terminaram no mês anterior. */
  async listVacationReturnDaysForMonth(year: number, month: number) {
    const firstDay = iterDays(year, month)[0];
    const prevLast = addDays(firstDay, -1);

    const rows = await prisma.vacation.findMany({
      where: { status: "APPROVED", endDate: toDbDate(prevLast) },
    });

    return rows.map((r) => ({
      employeeUuid: r.employeeId,
      date: firstDay,
    }));
  }

  async listFlightDaysForMonth(year: number, month: number, options?: { excludeRequests?: boolean }) {
    const days = iterDays(year, month);
    const start = toDbDate(days[0]);
    const end = toDbDate(days[days.length - 1]);
    const rows = await prisma.flightAssignment.findMany({
      where: {
        date: { gte: start, lte: end },
        ...(options?.excludeRequests ? { source: { not: "REQUEST" } } : {}),
      },
    });

    return rows.map((r) => ({
      id: r.id,
      employeeUuid: r.employeeId,
      date: isoDateKey(r.date),
      description: r.description ?? undefined,
      source: r.source,
    }));
  }
}
export const calendarRepository = new CalendarRepository();
