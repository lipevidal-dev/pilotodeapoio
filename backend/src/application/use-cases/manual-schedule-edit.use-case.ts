import { ScheduleMonthNotFoundError } from "../errors/schedule.errors.js";
import {
  ManualEditBlockedError,
  SchedulePublishedCannotEditError,
} from "../errors/manual-edit.errors.js";
import { validateSchedule } from "../../domain/rules/engine.js";
import type { ValidateScheduleService } from "../services/validate-schedule.service.js";
import { validateScheduleService } from "../services/validate-schedule.service.js";
import type { OperationalCadastroService } from "../services/operational-cadastro.service.js";
import { operationalCadastroService } from "../services/operational-cadastro.service.js";
import { CalendarRepository } from "../../infrastructure/repositories/calendar.repository.js";
import { ManualScheduleEditRepository } from "../../infrastructure/repositories/manual-schedule-edit.repository.js";
import { ScheduleRepository } from "../../infrastructure/repositories/schedule.repository.js";
import { NextMotorConfigRepository } from "../../infrastructure/repositories/next-motor-config.repository.js";
import { applyMotorEmployeeShiftPrefs } from "../../domain/schedule/next-motor/next-motor-employee-prefs.js";
import { buildContextFromDbParts } from "../../infrastructure/mappers/schedule-context.mapper.js";
import { employeeCargoCode } from "../../infrastructure/mappers/employee.mapper.js";
import { validationIssuesToDb } from "../../infrastructure/mappers/violation.mapper.js";
import { isoDateKey } from "../../domain/rules/date-keys.js";
import {
  buildManualEditValidationContext,
  validateManualMove,
  validateManualSet,
  validateManualT8BlockSet,
} from "../../domain/schedule/manual-edit-validator.js";
import {
  isDateInScheduleMonth,
  normalizeT8BlockStarts,
  resolveT8BlockStart,
  t8BlockFromStart,
} from "../../domain/schedule/manual-edit-t8-block.js";
import type {
  ManualAllocationType,
  ManualEditCellPayload,
  ManualEditConflict,
  ManualEditMovePayload,
  ManualEditRangePayload,
} from "../../domain/schedule/manual-edit-types.js";
import { iterDateRange } from "../../domain/schedule/manual-edit-types.js";
import {
  applyInstructionShiftIfNeeded,
  baseShiftCode,
  isStationShiftCode,
} from "../../domain/schedule/instruction-shift.js";
import { isEmployeeInInstructionOnDate } from "../../domain/employee/instruction-period.js";
import { SHIFT_ALLOCATION_TYPES } from "../../domain/schedule/manual-edit-types.js";

export interface ManualEditResult {
  success: boolean;
  applied: number;
  conflicts: ManualEditConflict[];
  warnings: string[];
  scheduleMonth: NonNullable<Awaited<ReturnType<ManualScheduleEditRepository["findMonthById"]>>>;
  employees: Awaited<ReturnType<ScheduleRepository["listActiveEmployees"]>>;
  shifts: Awaited<ReturnType<ScheduleRepository["listShifts"]>>;
  assignments: NonNullable<Awaited<ReturnType<ScheduleRepository["findMonth"]>>>["assignments"];
  preAllocations: NonNullable<Awaited<ReturnType<ScheduleRepository["findMonth"]>>>["preAllocations"];
  operationalCadastros: Awaited<
    ReturnType<typeof operationalCadastroService.getOperationalCadastrosForMonth>
  >;
  validation: ReturnType<typeof validateScheduleService.execute>;
}

export class ManualScheduleEditUseCase {
  constructor(
    private readonly editRepo = new ManualScheduleEditRepository(),
    private readonly scheduleRepo = new ScheduleRepository(),
    private readonly calendarRepo = new CalendarRepository(),
    private readonly nextMotorRepo = new NextMotorConfigRepository(),
    private readonly cadastroService: OperationalCadastroService = operationalCadastroService,
    private readonly validator: ValidateScheduleService = validateScheduleService,
  ) {}

  async editCell(scheduleMonthId: string, payload: ManualEditCellPayload): Promise<ManualEditResult> {
    return this.applyToDates(scheduleMonthId, [payload.date], payload);
  }

  async editRange(scheduleMonthId: string, payload: ManualEditRangePayload): Promise<ManualEditResult> {
    const dates = iterDateRange(payload.startDate, payload.endDate);
    return this.applyToDates(scheduleMonthId, dates, payload);
  }

  async moveCell(scheduleMonthId: string, payload: ManualEditMovePayload): Promise<ManualEditResult> {
    const month = await this.loadEditableMonth(scheduleMonthId);
    const vctx = await this.buildValidation(month);
    const conflicts = validateManualMove(vctx, payload.source, payload.target, payload.force);
    this.assertNoBlockingConflicts(conflicts, payload.force);

    const srcOcc = vctx.occupancy.get(`${payload.source.employeeId}|${payload.source.date}`);
    let moveType: ManualAllocationType | null = null;
    if (srcOcc?.shiftCode) {
      const base = baseShiftCode(srcOcc.shiftCode);
      if (SHIFT_ALLOCATION_TYPES.has(base as ManualAllocationType)) {
        moveType = base as ManualAllocationType;
      }
    } else if (
      srcOcc?.hasFlight ||
      (srcOcc?.preallocLabel &&
        srcOcc.preallocLabel.toUpperCase().includes("VOO"))
    ) {
      moveType = "VOO";
    } else if (srcOcc?.preallocLabel) {
      const n = srcOcc.preallocLabel.toUpperCase();
      if (n === "ND") moveType = "ND";
      else if (n.includes("FOLGA PEDIDA")) moveType = "FP";
      else if (n === "FOLGA SOCIAL" || n === "FS") moveType = "FS";
      else if (n === "FOLGA AGRUPADA" || n === "FA") moveType = "FA";
      else if (n === "FOLGA") moveType = "FOLGA";
      else if (n === "SIMULADOR") moveType = "SIMULADOR";
      else if (n === "CURSO" || n === "CURSO ONLINE") moveType = "CURSO";
      else if (n === "CMA") moveType = "CMA";
      else if (n === "OUTRO") moveType = "OUTRO";
    }

    if (!moveType) {
      throw new ManualEditBlockedError([
        { code: "UNMOVABLE", message: "Conflito: alocação de origem não pode ser movida." },
      ]);
    }

    const t8BlockStart = resolveT8BlockStart(
      srcOcc?.shiftCode,
      srcOcc?.preallocLabel,
      payload.source.date,
      (day) => vctx.occupancy.get(`${payload.source.employeeId}|${day}`)?.shiftCode,
    );
    const isT8BlockMove =
      t8BlockStart != null &&
      (moveType === "ND" ||
        (moveType === "T8" &&
          vctx.occupancy.get(`${payload.source.employeeId}|${t8BlockFromStart(t8BlockStart).t8Second}`)
            ?.shiftCode === "T8"));

    if (isT8BlockMove && t8BlockStart) {
      const sourceBlock = t8BlockFromStart(t8BlockStart);
      for (const date of [sourceBlock.t8First, sourceBlock.t8Second, sourceBlock.nd]) {
        const occ = vctx.occupancy.get(`${payload.source.employeeId}|${date}`);
        if (occ?.shiftCode || occ?.preallocLabel) {
          await this.editRepo.clearDay(scheduleMonthId, payload.source.employeeId, date, {
            force: payload.force,
          });
        }
      }
      await this.applyT8Block(
        scheduleMonthId,
        payload.target.employeeId,
        payload.target.date,
        month.year,
        month.month,
      );
      return this.buildResult(scheduleMonthId, 3, []);
    }

    await this.editRepo.clearDay(scheduleMonthId, payload.source.employeeId, payload.source.date);
    await this.applyAllocationType(
      scheduleMonthId,
      payload.target.employeeId,
      payload.target.date,
      moveType,
      await this.scheduleRepo.listActiveEmployees(month.year, month.month),
    );

    return this.buildResult(scheduleMonthId, 1, []);
  }

  private async applyToDates(
    scheduleMonthId: string,
    dates: string[],
    payload: {
      employeeId: string;
      type: ManualAllocationType;
      mode: "set" | "clear";
      force?: boolean;
      notes?: string;
      countsAsShift?: boolean;
    },
  ): Promise<ManualEditResult> {
    const month = await this.loadEditableMonth(scheduleMonthId);
    const vctx = await this.buildValidation(month);
    const roster = await this.scheduleRepo.listActiveEmployees(month.year, month.month);
    const allConflicts: ManualEditConflict[] = [];

    if (payload.mode === "set" && payload.type === "T8_BLOCK") {
      const starts = normalizeT8BlockStarts(dates);
      for (const start of starts) {
        allConflicts.push(
          ...validateManualT8BlockSet(vctx, payload.employeeId, start, payload.force),
        );
      }
      this.assertNoBlockingConflicts(allConflicts, payload.force);

      let applied = 0;
      for (const start of starts) {
        await this.applyT8Block(
          scheduleMonthId,
          payload.employeeId,
          start,
          month.year,
          month.month,
          payload.force,
          roster,
        );
        applied += 3;
      }
      return this.buildResult(scheduleMonthId, applied, [], { employees: roster });
    }

    for (const date of dates) {
      const ref = { employeeId: payload.employeeId, date };
      const type = payload.mode === "clear" ? "CLEAR" : payload.type;
      const conflicts = validateManualSet(vctx, ref, type, payload.force);
      allConflicts.push(...conflicts);
    }

    this.assertNoBlockingConflicts(allConflicts, payload.force);

    let applied = 0;
    for (const date of dates) {
      if (payload.mode === "clear") {
        await this.editRepo.clearDay(scheduleMonthId, payload.employeeId, date, {
          force: payload.force,
        });
      } else {
        await this.applyAllocationType(
          scheduleMonthId,
          payload.employeeId,
          date,
          payload.type,
          roster,
          payload.notes,
          payload.countsAsShift,
        );
      }
      applied++;
    }

    return this.buildResult(scheduleMonthId, applied, [], { employees: roster });
  }

  private async applyAllocationType(
    scheduleMonthId: string,
    employeeId: string,
    date: string,
    type: ManualAllocationType,
    employees: Awaited<ReturnType<ScheduleRepository["listActiveEmployees"]>>,
    notes?: string,
    countsAsShift?: boolean,
  ): Promise<void> {
    if (!isStationShiftCode(type)) {
      await this.editRepo.applyAllocationType(scheduleMonthId, employeeId, date, type, notes, countsAsShift);
      return;
    }
    const emp = employees.find((e) => e.id === employeeId);
    const stored = applyInstructionShiftIfNeeded(
      type,
      isEmployeeInInstructionOnDate(
        {
          inInstruction: emp?.inInstruction,
          instructionStartDate: emp?.instructionStartDate,
          instructionEndDate: emp?.instructionEndDate,
        },
        date,
      ),
    );
    await this.editRepo.upsertShiftAssignment(scheduleMonthId, employeeId, date, stored);
  }

  private async applyT8Block(
    scheduleMonthId: string,
    employeeId: string,
    startDate: string,
    year: number,
    month: number,
    force?: boolean,
    employees?: Awaited<ReturnType<ScheduleRepository["listActiveEmployees"]>>,
  ): Promise<void> {
    const roster = employees ?? (await this.scheduleRepo.listActiveEmployees(year, month));
    const block = t8BlockFromStart(startDate);
    for (const date of [block.t8First, block.t8Second, block.nd]) {
      if (isDateInScheduleMonth(date, year, month)) {
        await this.editRepo.clearDay(scheduleMonthId, employeeId, date, { force });
      }
    }
    await this.applyAllocationType(scheduleMonthId, employeeId, block.t8First, "T8", roster);
    await this.applyAllocationType(scheduleMonthId, employeeId, block.t8Second, "T8", roster);
    if (isDateInScheduleMonth(block.nd, year, month)) {
      await this.editRepo.applyAllocationType(scheduleMonthId, employeeId, block.nd, "ND");
    }
  }

  private assertNoBlockingConflicts(conflicts: ManualEditConflict[], force?: boolean): void {
    const blocking = force
      ? conflicts.filter((c) => !c.requiresConfirmation)
      : conflicts;
    const unique = [...new Map(blocking.map((c) => [c.code + c.message, c])).values()];
    if (unique.length > 0) {
      throw new ManualEditBlockedError(unique);
    }
  }

  private async loadEditableMonth(scheduleMonthId: string) {
    const month = await this.editRepo.findMonthById(scheduleMonthId);
    if (!month) throw new ScheduleMonthNotFoundError(scheduleMonthId);
    if (month.status === "PUBLISHED") throw new SchedulePublishedCannotEditError();
    return month;
  }

  private async buildValidation(month: NonNullable<Awaited<ReturnType<ManualScheduleEditRepository["findMonthById"]>>>) {
    const employees = await this.scheduleRepo.listActiveEmployees(month.year, month.month);
    const shifts = await this.scheduleRepo.listShifts();
    const shiftRestrictionRows = await this.scheduleRepo.listShiftRestrictionsForMonth(
      month.year,
      month.month,
    );
    const preferredShiftRows = await this.scheduleRepo.listPreferredShiftsForMonth(
      month.year,
      month.month,
    );
    const motorCfg = await this.nextMotorRepo.getFullConfig();
    const shiftPrefs = applyMotorEmployeeShiftPrefs({
      preferredShiftRows,
      shiftRestrictionRows,
      employeePrefs: motorCfg.employeePrefs,
      shifts,
    });
    const noFlightDates = await this.scheduleRepo.listNoFlightDatesForMonth(month.year, month.month);
    const vacationDays = await this.calendarRepo.listVacationDaysForMonth(month.year, month.month);
    const approvedDayOff = await this.calendarRepo.listApprovedDayOffForMonth(month.year, month.month);
    const flightDays = await this.calendarRepo.listFlightDaysForMonth(month.year, month.month);

    const { context: ctx, uuidToDomainId } = buildContextFromDbParts({
      year: month.year,
      month: month.month,
      employees,
      shifts,
      assignments: month.assignments,
      preAllocations: month.preAllocations,
    });

    return buildManualEditValidationContext({
      ctx,
      uuidToDomainId,
      employees: employees.map((e) => ({
        id: e.id,
        name: e.name,
        role: employeeCargoCode(e),
        seniorityNumber: e.seniorityNumber,
      })),
      shiftRestrictionRows: shiftPrefs.shiftRestrictionRows,
      preferredShiftRows: shiftPrefs.preferredShiftRows,
      noFlightDates,
      vacationDays,
      approvedDayOff,
      assignments: month.assignments.map((a) => ({
        employeeId: a.employeeId,
        date: isoDateKey(a.date),
        shiftCode: a.shiftCode,
      })),
      preAllocations: month.preAllocations.map((p) => ({
        employeeId: p.employeeId,
        date: isoDateKey(p.date),
        label: p.label,
      })),
      flightDays,
    });
  }

  private async buildResult(
    scheduleMonthId: string,
    applied: number,
    warnings: string[],
    cached?: {
      employees?: Awaited<ReturnType<ScheduleRepository["listActiveEmployees"]>>;
      shifts?: Awaited<ReturnType<ScheduleRepository["listShifts"]>>;
    },
  ): Promise<ManualEditResult> {
    const month = await this.editRepo.findMonthById(scheduleMonthId);
    if (!month) throw new ScheduleMonthNotFoundError(scheduleMonthId);

    const [employees, shifts, operationalCadastros] = await Promise.all([
      cached?.employees
        ? Promise.resolve(cached.employees)
        : this.scheduleRepo.listActiveEmployees(month.year, month.month),
      cached?.shifts ? Promise.resolve(cached.shifts) : this.scheduleRepo.listShifts(),
      this.cadastroService.getOperationalCadastrosForMonth(
        month.year,
        month.month,
        undefined,
        month.preAllocations,
      ),
    ]);

    const { context: domainContext } = buildContextFromDbParts({
      year: month.year,
      month: month.month,
      employees,
      shifts,
      assignments: month.assignments,
      preAllocations: month.preAllocations,
    });
    const engineViolations = validateSchedule(domainContext);
    const validation = this.validator.execute(domainContext);
    const dbViolations = validationIssuesToDb(engineViolations, employees);
    await this.scheduleRepo.saveViolations(scheduleMonthId, dbViolations);

    // Espelha T8/T8→ND e 6x1→FOLGA no mês seguinte após edição manual.
    await this.scheduleRepo.syncCrossMonthContinuationsFromMonth(month.year, month.month);

    return {
      success: true,
      applied,
      conflicts: [],
      warnings,
      scheduleMonth: month,
      employees,
      shifts,
      assignments: month.assignments,
      preAllocations: month.preAllocations,
      operationalCadastros,
      validation,
    };
  }
}

export const manualScheduleEditUseCase = new ManualScheduleEditUseCase();
