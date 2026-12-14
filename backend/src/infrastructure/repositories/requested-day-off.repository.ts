import type { RequestedDayOffStatus } from "@prisma/client";
import { prisma } from "../database/prisma-client.js";
import {
  isPortalFpRequestNotes,
} from "../../domain/schedule/pending-request.js";

function toDbDate(iso: string): Date {
  return new Date(`${iso}T12:00:00.000Z`);
}

function monthDateBounds(year: number, month: number): { start: Date; end: Date } {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const dd = String(lastDay).padStart(2, "0");
  return {
    start: new Date(`${year}-${mm}-01T12:00:00.000Z`),
    end: new Date(`${year}-${mm}-${dd}T12:00:00.000Z`),
  };
}

export class RequestedDayOffRepository {
  findAll() {
    return prisma.requestedDayOff.findMany({
      include: { employee: true },
      orderBy: [{ date: "desc" }, { employee: { name: "asc" } }],
    });
  }

  findById(id: string) {
    return prisma.requestedDayOff.findUnique({
      where: { id },
      include: { employee: true },
    });
  }

  findByEmployeeDatesStatus(
    employeeId: string,
    dates: string[],
    status: RequestedDayOffStatus,
  ) {
    if (dates.length === 0) return Promise.resolve([]);
    return prisma.requestedDayOff.findMany({
      where: {
        employeeId,
        status,
        date: { in: dates.map(toDbDate) },
      },
      include: { employee: true },
    });
  }

  async countPortalFpRequestsInMonth(employeeId: string, year: number, month: number): Promise<number> {
    const { start, end } = monthDateBounds(year, month);
    const rows = await prisma.requestedDayOff.findMany({
      where: {
        employeeId,
        date: { gte: start, lte: end },
        status: { in: ["PENDING", "APPROVED"] },
      },
      select: { status: true, notes: true },
    });
    return rows.filter((row) => isPortalFpRequestNotes(row.notes, row.status)).length;
  }

  async findPortalFpRequestsInMonth(employeeId: string, year: number, month: number) {
    const { start, end } = monthDateBounds(year, month);
    const rows = await prisma.requestedDayOff.findMany({
      where: {
        employeeId,
        date: { gte: start, lte: end },
        status: { in: ["PENDING", "APPROVED"] },
      },
      include: { employee: true },
      orderBy: { date: "asc" },
    });
    return rows.filter((row) => isPortalFpRequestNotes(row.notes, row.status));
  }

  create(data: {
    employeeId: string;
    date: string;
    status?: RequestedDayOffStatus;
    notes?: string;
  }) {
    return prisma.requestedDayOff.create({
      data: {
        employeeId: data.employeeId,
        date: toDbDate(data.date),
        status: data.status ?? "PENDING",
        notes: data.notes,
      },
      include: { employee: true },
    });
  }

  delete(id: string) {
    return prisma.requestedDayOff.delete({ where: { id } });
  }

  update(
    id: string,
    data: {
      employeeId?: string;
      date?: string;
      status?: RequestedDayOffStatus;
      notes?: string | null;
    },
  ) {
    return prisma.requestedDayOff.update({
      where: { id },
      data: {
        employeeId: data.employeeId,
        date: data.date ? toDbDate(data.date) : undefined,
        status: data.status,
        notes: data.notes,
      },
      include: { employee: true },
    });
  }
}
