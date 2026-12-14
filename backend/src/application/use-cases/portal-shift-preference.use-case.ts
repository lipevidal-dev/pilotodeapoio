import { portalRequestUseCase } from "./portal-request.use-case.js";
import { portalPreferenceShiftCodesFor } from "../utils/portal-preference-shifts.js";
import { employeeMonthlyShiftPreferenceRepo } from "../../infrastructure/repositories/employee-monthly-shift-preference.repository.js";
import { ShiftRepository } from "../../infrastructure/repositories/shift.repository.js";
import { EmployeeRepository } from "../../infrastructure/repositories/employee.repository.js";

export class PortalShiftNotAvailableError extends Error {
  readonly code = "PORTAL_SHIFT_NOT_AVAILABLE";

  constructor() {
    super("Turno indisponível para preferência.");
    this.name = "PortalShiftNotAvailableError";
  }
}

export class PortalShiftPreferenceInvalidError extends Error {
  readonly code = "PORTAL_SHIFT_PREFERENCE_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "PortalShiftPreferenceInvalidError";
  }
}

export class PortalShiftPreferenceUseCase {
  private readonly shiftRepo = new ShiftRepository();
  private readonly employeeRepo = new EmployeeRepository();

  async getYearPreferences(userId: string, year: number) {
    const employeeId = await portalRequestUseCase.resolveEmployeeId(userId);
    const employee = await this.employeeRepo.findById(employeeId);
    if (!employee) {
      throw new PortalShiftPreferenceInvalidError("Funcionário não encontrado.");
    }

    const availableShifts = await this.listAvailableShifts(employee.type);
    const rows = await employeeMonthlyShiftPreferenceRepo.findByEmployeeYear(employeeId, year);
    const byMonth = new Map(rows.map((row) => [row.month, row]));

    const months = Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      const row = byMonth.get(month);
      return {
        month,
        shiftId: row?.shiftId ?? null,
        shiftCode: row?.shift.code.toUpperCase() ?? null,
        shiftName: row?.shift.name ?? null,
      };
    });

    return {
      year,
      employeeType: employee.type,
      availableShifts,
      months,
    };
  }

  async setMonthPreference(input: {
    userId: string;
    year: number;
    month: number;
    shiftId: string | null;
  }) {
    if (input.month < 1 || input.month > 12) {
      throw new PortalShiftPreferenceInvalidError("Mês inválido.");
    }

    const employeeId = await portalRequestUseCase.resolveEmployeeId(input.userId);
    const employee = await this.employeeRepo.findById(employeeId);
    if (!employee) {
      throw new PortalShiftPreferenceInvalidError("Funcionário não encontrado.");
    }

    if (!input.shiftId) {
      await employeeMonthlyShiftPreferenceRepo.deleteByEmployeeMonth(
        employeeId,
        input.year,
        input.month,
      );
      return { cleared: true, year: input.year, month: input.month };
    }

    const available = await this.listAvailableShifts(employee.type);
    const shift = available.find((s) => s.id === input.shiftId);
    if (!shift) {
      throw new PortalShiftNotAvailableError();
    }

    const row = await employeeMonthlyShiftPreferenceRepo.upsert({
      employeeId,
      year: input.year,
      month: input.month,
      shiftId: input.shiftId,
    });

    return {
      year: input.year,
      month: input.month,
      shiftId: row.shiftId,
      shiftCode: row.shift.code.toUpperCase(),
      shiftName: row.shift.name,
    };
  }

  private async listAvailableShifts(employeeType: string) {
    const allowedCodes = portalPreferenceShiftCodesFor(employeeType);
    const cargo = String(employeeType ?? "").trim().toUpperCase();
    const shifts = await this.shiftRepo.findAll(true);
    return shifts
      .filter((shift) => {
        const code = shift.code.toUpperCase();
        if (!allowedCodes.has(code)) return false;
        const allowed = shift.employeeTypeAllowed;
        if (allowed === "BOTH") return true;
        return allowed === cargo;
      })
      .map((shift) => ({
        id: shift.id,
        code: shift.code.toUpperCase(),
        name: shift.name,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }
}

export const portalShiftPreferenceUseCase = new PortalShiftPreferenceUseCase();
