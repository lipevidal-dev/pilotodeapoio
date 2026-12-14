import { ScheduleRepository } from "../../infrastructure/repositories/schedule.repository.js";
import { logOperationalCadastroDebug } from "../services/operational-cadastro-debug.js";
import { operationalCadastroService } from "../services/operational-cadastro.service.js";
import { ScheduleNotPublishedError } from "../errors/schedule.errors.js";
import { isPortalManualPreAllocation, isPortalOperationalCadastroVisible } from "../utils/portal-schedule.filter.js";
import { shiftSwapUseCase } from "./shift-swap.use-case.js";

export class ScheduleUseCase {
  constructor(private readonly scheduleRepo: ScheduleRepository = new ScheduleRepository()) {}

  async getPublishedMonth(year: number, month: number) {
    const record = await this.scheduleRepo.findPublishedMonth(year, month);
    if (!record) {
      throw new ScheduleNotPublishedError(year, month);
    }

    const shifts = await this.scheduleRepo.listShifts();
    const employees = await this.scheduleRepo.listActiveEmployees(year, month);

    return {
      scheduleMonth: record,
      employees,
      shifts,
      assignments: record.assignments,
      preAllocations: record.preAllocations,
    };
  }

  private async loadOperationalCadastros(year: number, month: number) {
    const operationalCadastros =
      await operationalCadastroService.getOperationalCadastrosForMonth(year, month);
    logOperationalCadastroDebug(year, month, operationalCadastros);
    return operationalCadastros;
  }

  async getOperationalCadastros(year: number, month: number, employeeId?: string) {
    return operationalCadastroService.getOperationalCadastrosForMonth(year, month, employeeId);
  }

  async getOperationalCadastrosDebug(year: number, month: number) {
    return operationalCadastroService.buildDebugReport(year, month);
  }

  async getPortalMonth(year: number, month: number) {
    const data = await this.getMonth(year, month);
    return {
      ...data,
      isPublished: data.scheduleMonth.status === "PUBLISHED",
    };
  }

  async getPortalScheduleForEmployee(employeeId: string, year: number, month: number) {
    const data = await this.getMonth(year, month);
    const isPublished = data.scheduleMonth.status === "PUBLISHED";
    // Portal: só trocas em que o colaborador participa (admin vê todas via getMonth).
    const shiftSwaps = (data.shiftSwaps ?? []).filter(
      (s) => s.requesterEmployeeId === employeeId || s.targetEmployeeId === employeeId,
    );

    if (isPublished) {
      return {
        scheduleMonth: data.scheduleMonth,
        employees: data.employees,
        shifts: data.shifts,
        assignments: data.assignments,
        preAllocations: data.preAllocations,
        operationalCadastros: data.operationalCadastros,
        shiftSwaps,
        isPublished: true,
      };
    }

    const operationalCadastros = data.operationalCadastros.filter((c) =>
      isPortalOperationalCadastroVisible(
        {
          employeeId: c.employeeId,
          label: c.label,
          source: c.source,
          metadata: c.metadata as Record<string, unknown> | undefined,
        },
        employeeId,
        { unpublished: true },
      ),
    );

    const preAllocations = data.preAllocations
      .filter((p) => p.employeeId === employeeId)
      .filter((p) => isPortalManualPreAllocation(p.label, p.notes));

    return {
      scheduleMonth: data.scheduleMonth,
      employees: data.employees,
      shifts: data.shifts,
      assignments: [],
      preAllocations,
      operationalCadastros,
      shiftSwaps,
      isPublished: false,
    };
  }

  async getMonth(year: number, month: number) {
    const record = await this.scheduleRepo.findMonth(year, month);
    if (!record) {
      const ensured = await this.scheduleRepo.ensureMonth(year, month);
      const [fresh, shifts, employees, operationalCadastros, shiftSwaps] = await Promise.all([
        this.scheduleRepo.findMonth(year, month),
        this.scheduleRepo.listShifts(),
        this.scheduleRepo.listActiveEmployees(year, month),
        this.loadOperationalCadastros(year, month),
        shiftSwapUseCase.listVisualForMonth(year, month),
      ]);
      return {
        scheduleMonth: ensured,
        employees,
        shifts,
        assignments: fresh?.assignments ?? [],
        preAllocations: fresh?.preAllocations ?? [],
        operationalCadastros,
        shiftSwaps,
        ruleViolations: [],
        validation: null,
      };
    }

    const [shifts, employees, operationalCadastros, shiftSwaps] = await Promise.all([
      this.scheduleRepo.listShifts(),
      this.scheduleRepo.listActiveEmployees(year, month),
      this.loadOperationalCadastros(year, month),
      shiftSwapUseCase.listVisualForMonth(year, month),
    ]);

    // GET não revalida o motor: violações já persistem em ruleViolations.
    // Evita CPU + ~50KB de payload em cada abertura da tela.
    return {
      scheduleMonth: record,
      employees,
      shifts,
      assignments: record.assignments,
      preAllocations: record.preAllocations,
      operationalCadastros,
      shiftSwaps,
      ruleViolations: record.ruleViolations,
      validation: null,
    };
  }
}

export const scheduleUseCase = new ScheduleUseCase();
