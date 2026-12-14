import type { Employee, Shift } from "@prisma/client";
import { employeeToApi } from "./employee-api.mapper.js";
import { shiftToApi } from "./shift-api.mapper.js";

type ScheduleEmployeeRow = Employee & { role?: { id: string; name: string; code: string } | null };

/** Metadados do mês — sem relations aninhadas (evita duplicar assignments no JSON). */
export function mapScheduleMonthMeta(month: {
  id: string;
  year: number;
  month: number;
  status: string;
}) {
  return {
    id: month.id,
    year: month.year,
    month: month.month,
    status: month.status,
  };
}

export function mapScheduleAssignmentRow(a: {
  id: string;
  scheduleMonthId: string;
  employeeId: string;
  date: Date | string;
  shiftCode: string;
  label: string | null;
  source: string;
}) {
  return {
    id: a.id,
    scheduleMonthId: a.scheduleMonthId,
    employeeId: a.employeeId,
    date: a.date,
    shiftCode: a.shiftCode,
    label: a.label,
    source: a.source,
  };
}

export function mapPreAllocationRow(p: {
  id: string;
  scheduleMonthId?: string;
  employeeId: string;
  date: Date | string;
  label: string;
  notes?: string | null;
  countsAsShift?: boolean;
  startTime?: string | null;
  endTime?: string | null;
}) {
  return {
    id: p.id,
    scheduleMonthId: p.scheduleMonthId,
    employeeId: p.employeeId,
    date: p.date,
    label: p.label,
    notes: p.notes ?? null,
    countsAsShift: p.countsAsShift ?? false,
    startTime: p.startTime ?? null,
    endTime: p.endTime ?? null,
  };
}

export function mapRuleViolationRow(v: {
  id: string;
  severity: string;
  ruleCode: string;
  message: string;
  date: Date | string | null;
  employeeId: string | null;
}) {
  return {
    id: v.id,
    severity: v.severity,
    ruleCode: v.ruleCode,
    message: v.message,
    date: v.date,
    employeeId: v.employeeId,
  };
}

export function mapScheduleEmployees(rows: ScheduleEmployeeRow[]) {
  return rows.map((row) => employeeToApi(row as Parameters<typeof employeeToApi>[0]));
}

export function mapScheduleShifts(rows: Shift[]) {
  return rows.map((row) => shiftToApi(row));
}

/** Payload de leitura da escala — sem employee embutido nem mês duplicado. */
export function mapScheduleReadPayload(data: {
  scheduleMonth: { id: string; year: number; month: number; status: string };
  employees: ScheduleEmployeeRow[];
  shifts: Shift[];
  assignments: Array<{
    id: string;
    scheduleMonthId: string;
    employeeId: string;
    date: Date | string;
    shiftCode: string;
    label: string | null;
    source: string;
  }>;
  preAllocations: Array<{
    id: string;
    scheduleMonthId?: string;
    employeeId: string;
    date: Date | string;
    label: string;
    notes?: string | null;
    countsAsShift?: boolean;
    startTime?: string | null;
    endTime?: string | null;
  }>;
  operationalCadastros?: unknown;
  shiftSwaps?: unknown;
  ruleViolations?: Array<{
    id: string;
    severity: string;
    ruleCode: string;
    message: string;
    date: Date | string | null;
    employeeId: string | null;
  }>;
  isPublished?: boolean;
  portalFpRequestedCount?: number;
  portalFpRequestedLimit?: number;
  initializedFromPlanned?: boolean;
  validation?: unknown;
}) {
  return {
    scheduleMonth: mapScheduleMonthMeta(data.scheduleMonth),
    employees: mapScheduleEmployees(data.employees),
    shifts: mapScheduleShifts(data.shifts),
    assignments: data.assignments.map(mapScheduleAssignmentRow),
    preAllocations: data.preAllocations.map(mapPreAllocationRow),
    ...(data.operationalCadastros !== undefined
      ? { operationalCadastros: data.operationalCadastros }
      : {}),
    ...(data.shiftSwaps !== undefined ? { shiftSwaps: data.shiftSwaps } : {}),
    ...(data.ruleViolations !== undefined
      ? { ruleViolations: data.ruleViolations.map(mapRuleViolationRow) }
      : {}),
    ...(data.isPublished !== undefined ? { isPublished: data.isPublished } : {}),
    ...(data.portalFpRequestedCount !== undefined
      ? { portalFpRequestedCount: data.portalFpRequestedCount }
      : {}),
    ...(data.portalFpRequestedLimit !== undefined
      ? { portalFpRequestedLimit: data.portalFpRequestedLimit }
      : {}),
    ...(data.initializedFromPlanned !== undefined
      ? { initializedFromPlanned: data.initializedFromPlanned }
      : {}),
    ...(data.validation !== undefined ? { validation: data.validation } : {}),
  };
}
