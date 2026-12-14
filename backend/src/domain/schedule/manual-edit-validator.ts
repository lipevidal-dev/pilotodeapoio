import { normalizeOperationalLabel } from "./operational-labels.js";
import type {
  ManualAllocationType,
  ManualEditCellRef,
  ManualEditConflict,
} from "./manual-edit-types.js";
import { SHIFT_ALLOCATION_TYPES } from "./manual-edit-types.js";
import { baseShiftCode } from "./instruction-shift.js";
import {
  isDateInScheduleMonth,
  resolveT8BlockStart,
  t8BlockFromStart,
} from "./manual-edit-t8-block.js";
import type { ScheduleContext } from "./types.js";

export interface DayOccupancy {
  shiftCode?: string;
  preallocLabel?: string;
  hasFlight: boolean;
  hasVacation: boolean;
  hasRequestedOff: boolean;
}

export interface ManualEditValidationContext {
  scheduleContext: ScheduleContext;
  idByUuid: Map<string, number>;
  uuidById: Map<number, string>;
  nameByUuid: Map<string, string>;
  shiftRestrictions: Map<string, Set<string>>;
  preferredShifts: Map<string, Set<string>>;
  parallelShiftCodes: Set<string>;
  noFlightDates: Map<string, Set<string>>;
  vacationDates: Map<string, Set<string>>;
  requestedOffDates: Map<string, Set<string>>;
  occupancy: Map<string, DayOccupancy>;
}

function occKey(employeeId: string, date: string): string {
  return `${employeeId}|${date}`;
}

/** Alinha UUID → id numérico do domínio pelo nome (testes / contextos sintéticos). */
export function buildUuidToDomainIdByName(
  ctx: ScheduleContext,
  employees: Array<{ id: string; name: string }>,
): Map<string, number> {
  const nameToDomainId = new Map(ctx.employees.map((e) => [e.name, e.id]));
  const map = new Map<string, number>();
  for (const employee of employees) {
    const domainId = nameToDomainId.get(employee.name);
    if (domainId != null) map.set(employee.id, domainId);
  }
  return map;
}

export function buildManualEditValidationContext(params: {
  ctx: ScheduleContext;
  uuidToDomainId: Map<string, number>;
  employees: Array<{ id: string; name: string; role: string; seniorityNumber?: number }>;
  shiftRestrictionRows: Array<{ employeeUuid: string; shiftCode: string }>;
  preferredShiftRows?: Array<{ employeeUuid: string; shiftCode: string }>;
  noFlightDates: Array<{ employeeUuid: string; date: string }>;
  vacationDays: Array<{ employeeUuid: string; date: string }>;
  approvedDayOff: Array<{ employeeUuid: string; date: string }>;
  assignments: Array<{ employeeId: string; date: string; shiftCode: string }>;
  preAllocations: Array<{ employeeId: string; date: string; label: string }>;
  flightDays: Array<{ employeeUuid: string; date: string }>;
}): ManualEditValidationContext {
  const idByUuid = params.uuidToDomainId;
  const uuidById = new Map<number, string>();
  for (const [uuid, domainId] of idByUuid) {
    uuidById.set(domainId, uuid);
  }
  const nameByUuid = new Map(params.employees.map((e) => [e.id, e.name]));

  const shiftRestrictions = new Map<string, Set<string>>();
  for (const row of params.shiftRestrictionRows) {
    const set = shiftRestrictions.get(row.employeeUuid) ?? new Set<string>();
    set.add(row.shiftCode.toUpperCase());
    shiftRestrictions.set(row.employeeUuid, set);
  }

  const preferredShifts = new Map<string, Set<string>>();
  for (const row of params.preferredShiftRows ?? []) {
    const set = preferredShifts.get(row.employeeUuid) ?? new Set<string>();
    set.add(row.shiftCode.toUpperCase());
    preferredShifts.set(row.employeeUuid, set);
  }

  const parallelShiftCodes = new Set(
    params.ctx.shifts
      .filter((s) => s.coverageType === "PARALLEL")
      .map((s) => s.code.toUpperCase()),
  );

  const noFlightDates = new Map<string, Set<string>>();
  for (const row of params.noFlightDates) {
    const set = noFlightDates.get(row.employeeUuid) ?? new Set<string>();
    set.add(row.date);
    noFlightDates.set(row.employeeUuid, set);
  }

  const vacationDates = new Map<string, Set<string>>();
  for (const row of params.vacationDays) {
    const set = vacationDates.get(row.employeeUuid) ?? new Set<string>();
    set.add(row.date);
    vacationDates.set(row.employeeUuid, set);
  }

  const requestedOffDates = new Map<string, Set<string>>();
  for (const row of params.approvedDayOff) {
    const set = requestedOffDates.get(row.employeeUuid) ?? new Set<string>();
    set.add(row.date);
    requestedOffDates.set(row.employeeUuid, set);
  }

  const occupancy = new Map<string, DayOccupancy>();
  for (const a of params.assignments) {
    const key = occKey(a.employeeId, a.date);
    const cur = occupancy.get(key) ?? { hasFlight: false, hasVacation: false, hasRequestedOff: false };
    cur.shiftCode = a.shiftCode;
    occupancy.set(key, cur);
  }
  for (const p of params.preAllocations) {
    const key = occKey(p.employeeId, p.date);
    const cur = occupancy.get(key) ?? { hasFlight: false, hasVacation: false, hasRequestedOff: false };
    cur.preallocLabel = p.label;
    occupancy.set(key, cur);
  }
  for (const f of params.flightDays) {
    const key = occKey(f.employeeUuid, f.date);
    const cur = occupancy.get(key) ?? { hasFlight: false, hasVacation: false, hasRequestedOff: false };
    cur.hasFlight = true;
    occupancy.set(key, cur);
  }
  for (const [uuid, dates] of vacationDates) {
    for (const date of dates) {
      const key = occKey(uuid, date);
      const cur = occupancy.get(key) ?? { hasFlight: false, hasVacation: false, hasRequestedOff: false };
      cur.hasVacation = true;
      occupancy.set(key, cur);
    }
  }
  for (const [uuid, dates] of requestedOffDates) {
    for (const date of dates) {
      const key = occKey(uuid, date);
      const cur = occupancy.get(key) ?? { hasFlight: false, hasVacation: false, hasRequestedOff: false };
      cur.hasRequestedOff = true;
      occupancy.set(key, cur);
    }
  }

  const shiftRestrictionsDomain = new Map<number, Set<string>>();
  for (const [uuid, codes] of shiftRestrictions) {
    const did = idByUuid.get(uuid);
    if (did != null) shiftRestrictionsDomain.set(did, codes);
  }

  const preferredShiftsDomain = new Map<number, Set<string>>();
  for (const [uuid, codes] of preferredShifts) {
    const did = idByUuid.get(uuid);
    if (did != null) preferredShiftsDomain.set(did, codes);
  }

  return {
    scheduleContext: {
      ...params.ctx,
      shiftRestrictions:
        shiftRestrictionsDomain.size > 0 ? shiftRestrictionsDomain : undefined,
      preferredShifts:
        preferredShiftsDomain.size > 0 ? preferredShiftsDomain : undefined,
    },
    idByUuid,
    uuidById,
    nameByUuid,
    shiftRestrictions,
    preferredShifts,
    parallelShiftCodes,
    noFlightDates,
    vacationDates,
    requestedOffDates,
    occupancy,
  };
}

function getOccupancy(v: ManualEditValidationContext, ref: ManualEditCellRef): DayOccupancy {
  return (
    v.occupancy.get(occKey(ref.employeeId, ref.date)) ?? {
      hasFlight: false,
      hasVacation: false,
      hasRequestedOff: false,
    }
  );
}

function employeeDomainId(v: ManualEditValidationContext, uuid: string): number | null {
  return v.idByUuid.get(uuid) ?? null;
}

function isPreallocVoo(occ: DayOccupancy): boolean {
  return normalizeOperationalLabel(occ.preallocLabel ?? "").toUpperCase() === "VOO";
}

function shiftOnDay(v: ManualEditValidationContext, employeeId: string, date: string): string | undefined {
  return getOccupancy(v, { employeeId, date }).shiftCode;
}

/** Bloco T8/T8/ND existente — T8 isolado (manual) move como célula única. */
function isExistingT8BlockMove(
  v: ManualEditValidationContext,
  source: ManualEditCellRef,
  moveType: ManualAllocationType,
  t8BlockStart: string | null,
): boolean {
  if (!t8BlockStart) return false;
  if (moveType === "ND") return true;
  if (moveType === "T8") {
    return shiftOnDay(v, source.employeeId, t8BlockFromStart(t8BlockStart).t8Second) === "T8";
  }
  return false;
}

/**
 * Alocação manual na escala: sem restrições operacionais (12h, meta, preferência, etc.).
 * O motor continua aplicando regras apenas na geração automática.
 */
export function validateManualT8BlockSet(
  v: ManualEditValidationContext,
  employeeId: string,
  startDate: string,
  _force?: boolean,
): ManualEditConflict[] {
  const { year, month } = v.scheduleContext;
  const block = t8BlockFromStart(startDate);
  const conflicts: ManualEditConflict[] = [];

  if (!isDateInScheduleMonth(block.t8Second, year, month)) {
    conflicts.push({
      code: "T8_BLOCK_INCOMPLETE",
      message: "Conflito: bloco T8/T8/ND requer dois dias T8 consecutivos dentro do mês.",
    });
    return conflicts;
  }

  const emp = v.scheduleContext.employees.find((e) => e.id === employeeDomainId(v, employeeId));
  if (!emp) {
    conflicts.push({ code: "EMPLOYEE_NOT_FOUND", message: "Funcionário não encontrado." });
  }

  return conflicts;
}

export function validateManualSet(
  v: ManualEditValidationContext,
  ref: ManualEditCellRef,
  type: ManualAllocationType,
  _force?: boolean,
): ManualEditConflict[] {
  if (type === "CLEAR") {
    return [];
  }

  const emp = v.scheduleContext.employees.find((e) => e.id === employeeDomainId(v, ref.employeeId));
  if (!emp) {
    return [{ code: "EMPLOYEE_NOT_FOUND", message: "Funcionário não encontrado." }];
  }

  if (type === "T8_BLOCK") {
    return validateManualT8BlockSet(v, ref.employeeId, ref.date, _force);
  }

  return [];
}

export function validateManualMove(
  v: ManualEditValidationContext,
  source: ManualEditCellRef,
  target: ManualEditCellRef,
  force?: boolean,
): ManualEditConflict[] {
  const src = getOccupancy(v, source);
  const conflicts: ManualEditConflict[] = [];

  if (!src.shiftCode && !src.preallocLabel && !src.hasFlight) {
    conflicts.push({ code: "EMPTY_SOURCE", message: "Conflito: célula de origem está vazia." });
    return conflicts;
  }

  let moveType: ManualAllocationType | null = null;
  if (src.shiftCode) {
    const base = baseShiftCode(src.shiftCode);
    if (SHIFT_ALLOCATION_TYPES.has(base as ManualAllocationType)) {
      moveType = base as ManualAllocationType;
    }
  } else if (src.hasFlight || isPreallocVoo(src)) {
    moveType = "VOO";
  } else if (src.preallocLabel) {
    const n = normalizeOperationalLabel(src.preallocLabel).toUpperCase();
    if (n === "ND") moveType = "ND";
    else if (n.includes("FOLGA PEDIDA")) moveType = "FP";
    else if (n === "FOLGA SOCIAL" || n === "FS") moveType = "FS";
    else if (n === "FOLGA AGRUPADA" || n === "FA") moveType = "FA";
    else if (n === "FOLGA") moveType = "FOLGA";
    else if (n.includes("FOLGA ANIVERS") || n === "FANI") moveType = "FANI";
    else if (n === "SIMULADOR") moveType = "SIMULADOR";
    else if (n === "CURSO" || n === "CURSO ONLINE") moveType = n === "CURSO ONLINE" ? "CURSO_ONLINE" : "CURSO";
    else if (n === "CMA") moveType = "CMA";
    else if (n === "OUTRO") moveType = "OUTRO";
  }

  if (!moveType || moveType === "CLEAR") {
    conflicts.push({ code: "UNMOVABLE", message: "Conflito: este tipo de alocação não pode ser movido." });
    return conflicts;
  }

  const t8BlockStart = resolveT8BlockStart(
    src.shiftCode,
    src.preallocLabel,
    source.date,
    (day) => shiftOnDay(v, source.employeeId, day),
  );
  const isT8BlockMove = isExistingT8BlockMove(v, source, moveType, t8BlockStart);

  if (isT8BlockMove && t8BlockStart) {
    conflicts.push(...validateManualT8BlockSet(v, target.employeeId, target.date, force));
  } else {
    conflicts.push(...validateManualSet(v, target, moveType, force));
  }

  return conflicts;
}
