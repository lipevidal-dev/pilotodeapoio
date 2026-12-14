import { prisma } from "../database/prisma-client.js";

const includeShift = {
  shift: { select: { id: true, code: true, name: true } },
} as const;

export class EmployeeMonthlyShiftPreferenceRepository {
  findByEmployeeYear(employeeId: string, year: number) {
    return prisma.employeeMonthlyShiftPreference.findMany({
      where: { employeeId, year, priority: 1 },
      include: includeShift,
      orderBy: { month: "asc" },
    });
  }

  findByEmployeeMonth(employeeId: string, year: number, month: number) {
    return prisma.employeeMonthlyShiftPreference.findFirst({
      where: { employeeId, year, month, priority: 1 },
      include: includeShift,
    });
  }

  findByMonth(year: number, month: number) {
    return prisma.employeeMonthlyShiftPreference.findMany({
      where: { year, month, priority: 1 },
      include: { shift: { select: { code: true } } },
    });
  }

  /** Substitui qualquer preferência existente no mês — no máximo 1 turno por mês. */
  async upsert(input: { employeeId: string; year: number; month: number; shiftId: string }) {
    await prisma.employeeMonthlyShiftPreference.deleteMany({
      where: {
        employeeId: input.employeeId,
        year: input.year,
        month: input.month,
      },
    });
    return prisma.employeeMonthlyShiftPreference.create({
      data: {
        employeeId: input.employeeId,
        year: input.year,
        month: input.month,
        shiftId: input.shiftId,
        priority: 1,
      },
      include: includeShift,
    });
  }

  deleteByEmployeeMonth(employeeId: string, year: number, month: number) {
    return prisma.employeeMonthlyShiftPreference.deleteMany({
      where: { employeeId, year, month },
    });
  }
}

export const employeeMonthlyShiftPreferenceRepo = new EmployeeMonthlyShiftPreferenceRepository();
