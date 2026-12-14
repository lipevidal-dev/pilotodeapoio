import type { EmployeeType, UserRole } from "@prisma/client";

import {

  RoleInactiveError,

  RoleNotFoundError,

  UnsupportedMotorRoleError,

} from "../errors/role.errors.js";

import { employeeToApi } from "../../infrastructure/mappers/employee-api.mapper.js";

import { EmployeeRepository } from "../../infrastructure/repositories/employee.repository.js";

import { normalizeInstructionFields } from "../../domain/employee/instruction-period.js";
import { isoDateKey } from "../../domain/rules/date-keys.js";
import { RoleRepository } from "../../infrastructure/repositories/role.repository.js";

import {

  canPhysicallyDeleteEmployee,

  EmployeeHasOperationalHistoryError,

} from "./employee-delete.js";

import {
  EmployeeDuplicatePreferredShiftError,
  EmployeeFcfConfigInvalidError,
  EmployeeFcfShiftNotFoundError,
  EmployeePortalLoginInUseError,
  EmployeePortalPasswordRequiredError,
  EmployeePreferredShiftNotFoundError,
  EmployeeShiftPreferenceConflictError,
} from "../errors/employee.errors.js";
import { normalizeFcfSchedule, parseFcfScheduleJson, validateFcfConfig, type FcfScheduleEntry } from "../../domain/employee/fcf-config.js";

import { ShiftRepository } from "../../infrastructure/repositories/shift.repository.js";
import { userRepository } from "../../infrastructure/repositories/user.repository.js";
import { hashPassword } from "../../infrastructure/auth/password.js";
import { birthdayFaniSyncService } from "../services/birthday-fani-sync.service.js";

const PORTAL_USER_ROLE: UserRole = "OPERATOR";



function toEmployeeType(code: string): EmployeeType {

  const upper = code.toUpperCase();

  if (upper === "APAO") return "APAO";

  if (upper === "PAO") return "PAO";

  throw new UnsupportedMotorRoleError(code);

}



type RestrictionFields = {

  noFlightDates?: string[];

  restrictedShiftIds?: string[];

  preferredShiftIds?: string[];

  specificShiftRequests?: Array<{
    shiftId: string;
    year?: number | null;
    month?: number | null;
    dayOfMonth?: number | null;
    weekday?: number | null;
  }>;

  isFcf?: boolean;

  fcfSchedule?: Parameters<typeof normalizeFcfSchedule>[0];

  inInstruction?: boolean;

  instructionStartDate?: string | null;

  instructionEndDate?: string | null;

  manualScheduleOnly?: boolean;

  inactiveAt?: string | null;

  isCmte?: boolean;

  portalLogin?: string | null;

  portalPassword?: string | null;

};



export class EmployeeUseCase {

  constructor(

    private readonly repo = new EmployeeRepository(),

    private readonly roleRepo = new RoleRepository(),

    private readonly shiftRepo = new ShiftRepository(),

  ) {}



  async list(activeOnly = false) {

    const rows = await this.repo.findAll(activeOnly);

    return rows.map((row) =>

      employeeToApi({

        ...row,

        flightRestrictions: [],

        shiftRestrictions: [],

        preferredShifts: [],

      }),

    );

  }



  async getById(id: string) {

    const row = await this.repo.findById(id);

    if (!row) return null;

    let shiftById: Map<string, import("@prisma/client").Shift> | undefined;

    if (row.isFcf) {

      const shifts = await this.shiftRepo.findAll(false);

      shiftById = new Map(shifts.map((s) => [s.id, s]));

    }

    return employeeToApi(row, shiftById);

  }



  private async resolveRoleForCreate(roleId?: string, type?: string) {

    if (roleId) {

      const role = await this.roleRepo.findById(roleId);

      if (!role) throw new RoleNotFoundError();

      if (!role.active) throw new RoleInactiveError();

      return { roleId: role.id, type: toEmployeeType(role.code) };

    }

    const code = type!.toUpperCase();

    const role = await this.roleRepo.findByCode(code);

    return {

      roleId: role?.id ?? null,

      type: toEmployeeType(code),

    };

  }



  private async resolveRoleForUpdate(

    roleId: string | undefined,

    type: string | undefined,

    isCreate: boolean,

  ) {

    if (roleId !== undefined) {

      const role = await this.roleRepo.findById(roleId);

      if (!role) throw new RoleNotFoundError();

      if (isCreate && !role.active) throw new RoleInactiveError();

      return { roleId: role.id, type: toEmployeeType(role.code) };

    }

    if (type !== undefined) {

      const role = await this.roleRepo.findByCode(type);

      return {

        roleId: role?.id ?? null,

        type: toEmployeeType(type),

      };

    }

    return null;

  }



  private async validateShiftPreferences(
    restrictedShiftIds: string[] | undefined,
    preferredShiftIds: string[] | undefined,
    current?: { restrictedShiftIds: string[]; preferredShiftIds: string[] },
  ): Promise<void> {
    const restricted = restrictedShiftIds ?? current?.restrictedShiftIds ?? [];
    const preferred = preferredShiftIds ?? current?.preferredShiftIds ?? [];

    if (preferred.length !== new Set(preferred).size) {
      throw new EmployeeDuplicatePreferredShiftError();
    }

    if (preferred.length > 0) {
      const shifts = await this.shiftRepo.findAll(false);
      const validIds = new Set(shifts.map((s) => s.id));
      for (const shiftId of preferred) {
        if (!validIds.has(shiftId)) {
          throw new EmployeePreferredShiftNotFoundError(shiftId);
        }
      }
    }

    const restrictedSet = new Set(restricted);
    for (const shiftId of preferred) {
      if (restrictedSet.has(shiftId)) {
        throw new EmployeeShiftPreferenceConflictError();
      }
    }
  }



  private async validateFcfConfig(
    isFcf: boolean,
    fcfSchedule: Parameters<typeof normalizeFcfSchedule>[0] | undefined,
  ): Promise<{ isFcf: boolean; fcfSchedule: FcfScheduleEntry[] }> {
    const normalized = normalizeFcfSchedule(fcfSchedule ?? []);
    const msg = validateFcfConfig({ isFcf, fcfSchedule: normalized });
    if (msg) throw new EmployeeFcfConfigInvalidError(msg);
    if (!isFcf) {
      return { isFcf: false, fcfSchedule: [] };
    }
    if (normalized.length > 0) {
      const shifts = await this.shiftRepo.findAll(false);
      const activeIds = new Set(shifts.filter((s) => s.active).map((s) => s.id));
      for (const entry of normalized) {
        if (!activeIds.has(entry.shiftId)) {
          throw new EmployeeFcfShiftNotFoundError(entry.shiftId);
        }
      }
    }
    return { isFcf: true, fcfSchedule: normalized };
  }

  private resolveFcfFields(
    data: RestrictionFields,
    current?: { isFcf: boolean; fcfSchedule: FcfScheduleEntry[] },
  ): { isFcf: boolean; fcfSchedule: FcfScheduleEntry[] } | undefined {
    if (data.isFcf === undefined && data.fcfSchedule === undefined) {
      return undefined;
    }
    const isFcf = data.isFcf ?? current?.isFcf ?? false;
    const fcfSchedule = isFcf
      ? normalizeFcfSchedule(data.fcfSchedule ?? parseFcfScheduleJson(current?.fcfSchedule ?? []))
      : [];
    return { isFcf, fcfSchedule };
  }

  private async syncPortalUser(input: {
    employeeId: string;
    employeeName: string;
    portalLogin?: string | null;
    portalPassword?: string | null;
  }): Promise<void> {
    if (input.portalLogin === undefined && input.portalPassword === undefined) {
      return;
    }

    const login = input.portalLogin?.trim().toLowerCase() ?? "";
    const password = input.portalPassword?.trim() ?? "";
    const existing = await userRepository.findByEmployeeId(input.employeeId);

    if (!login) {
      if (existing) {
        await userRepository.delete(existing.id);
      }
      return;
    }

    const emailTaken = await userRepository.findByEmail(login);
    if (emailTaken && emailTaken.id !== existing?.id) {
      throw new EmployeePortalLoginInUseError();
    }

    if (!existing && !password) {
      throw new EmployeePortalPasswordRequiredError();
    }

    if (existing) {
      await userRepository.update(existing.id, {
        name: input.employeeName,
        email: login,
        employeeId: input.employeeId,
        passwordHash: password ? hashPassword(password) : undefined,
      });
      return;
    }

    await userRepository.create({
      name: input.employeeName,
      email: login,
      passwordHash: hashPassword(password),
      role: PORTAL_USER_ROLE,
      employeeId: input.employeeId,
    });
  }



  async create(

    data: {

      name: string;

      roleId?: string;

      type?: string;

      birthDate?: string | null;

      seniorityNumber?: number;

      active?: boolean;
      inactiveAt?: string | null;

    } & RestrictionFields,

  ) {

    const resolved = await this.resolveRoleForCreate(data.roleId, data.type);

    await this.validateShiftPreferences(data.restrictedShiftIds, data.preferredShiftIds);

    const fcf = await this.validateFcfConfig(data.isFcf ?? false, data.fcfSchedule);

    const row = await this.repo.create({

      name: data.name,

      type: resolved.type,

      roleId: resolved.roleId,

      birthDate: data.birthDate ?? null,

      seniorityNumber: data.seniorityNumber,

      active: data.active ?? true,
      inactiveAt: data.inactiveAt ?? null,

      noFlightDates: data.noFlightDates,

      restrictedShiftIds: data.restrictedShiftIds,

      preferredShiftIds: data.preferredShiftIds,

      specificShiftRequests: data.specificShiftRequests,

      isFcf: fcf.isFcf,

      fcfSchedule: fcf.fcfSchedule,

      ...normalizeInstructionFields({
        inInstruction: data.inInstruction,
        instructionStartDate: data.instructionStartDate,
        instructionEndDate: data.instructionEndDate,
      }),

      manualScheduleOnly: data.manualScheduleOnly ?? false,

      isCmte: data.isCmte ?? false,

    });

    await this.syncPortalUser({
      employeeId: row.id,
      employeeName: data.name,
      portalLogin: data.portalLogin,
      portalPassword: data.portalPassword,
    });

    if (data.birthDate) {
      await birthdayFaniSyncService.syncForEmployee(row.id, data.birthDate);
    }

    const refreshed = await this.repo.findById(row.id);
    return employeeToApi(refreshed ?? row);

  }



  async update(

    id: string,

    data: {

      name?: string;

      roleId?: string;

      type?: string;

      birthDate?: string | null;

      seniorityNumber?: number | null;

      active?: boolean;
      inactiveAt?: string | null;

    } & RestrictionFields,

  ) {

    const current = await this.repo.findById(id);

    if (!current) throw new Error("NOT_FOUND");



    const currentDetail = await this.repo.findById(id);

    await this.validateShiftPreferences(
      data.restrictedShiftIds,
      data.preferredShiftIds,
      currentDetail
        ? {
            restrictedShiftIds: (currentDetail.shiftRestrictions ?? []).map((r) => r.shiftId),
            preferredShiftIds: (currentDetail.preferredShifts ?? []).map((r) => r.shiftId),
          }
        : undefined,
    );

    const fcfResolved = this.resolveFcfFields(data, currentDetail
      ? {
          isFcf: currentDetail.isFcf,
          fcfSchedule: parseFcfScheduleJson(currentDetail.fcfSchedule),
        }
      : undefined);
    const fcf = fcfResolved
      ? await this.validateFcfConfig(fcfResolved.isFcf, fcfResolved.fcfSchedule)
      : undefined;

    const resolved = await this.resolveRoleForUpdate(data.roleId, data.type, false);

    const patch: Parameters<EmployeeRepository["update"]>[1] = {};

    if (data.name !== undefined) patch.name = data.name;

    if (data.active !== undefined) patch.active = data.active;
    if (data.inactiveAt !== undefined) patch.inactiveAt = data.inactiveAt;

    if (data.birthDate !== undefined) patch.birthDate = data.birthDate;

    if (data.seniorityNumber !== undefined) patch.seniorityNumber = data.seniorityNumber;

    if (data.manualScheduleOnly !== undefined) patch.manualScheduleOnly = data.manualScheduleOnly;

    if (data.isCmte !== undefined) patch.isCmte = data.isCmte;

    if (data.noFlightDates !== undefined) patch.noFlightDates = data.noFlightDates;

    if (data.restrictedShiftIds !== undefined) patch.restrictedShiftIds = data.restrictedShiftIds;

    if (data.preferredShiftIds !== undefined) patch.preferredShiftIds = data.preferredShiftIds;

    if (data.specificShiftRequests !== undefined) patch.specificShiftRequests = data.specificShiftRequests;

    if (fcf) {
      patch.isFcf = fcf.isFcf;
      patch.fcfSchedule = fcf.fcfSchedule;
    }

    if (
      data.inInstruction !== undefined ||
      data.instructionStartDate !== undefined ||
      data.instructionEndDate !== undefined
    ) {
      const currentInstruction = currentDetail
        ? {
            inInstruction: currentDetail.inInstruction,
            instructionStartDate: currentDetail.instructionStartDate
              ? isoDateKey(currentDetail.instructionStartDate)
              : null,
            instructionEndDate: currentDetail.instructionEndDate
              ? isoDateKey(currentDetail.instructionEndDate)
              : null,
          }
        : { inInstruction: false, instructionStartDate: null, instructionEndDate: null };

      Object.assign(
        patch,
        normalizeInstructionFields({
          inInstruction: data.inInstruction ?? currentInstruction.inInstruction,
          instructionStartDate:
            data.instructionStartDate !== undefined
              ? data.instructionStartDate
              : currentInstruction.instructionStartDate,
          instructionEndDate:
            data.instructionEndDate !== undefined
              ? data.instructionEndDate
              : currentInstruction.instructionEndDate,
        }),
      );
    }

    if (resolved) {

      patch.roleId = resolved.roleId;

      patch.type = resolved.type;

    }



    const row = await this.repo.update(id, patch);

    if (data.portalLogin !== undefined || data.portalPassword !== undefined) {
      await this.syncPortalUser({
        employeeId: id,
        employeeName: data.name ?? current.name,
        portalLogin: data.portalLogin,
        portalPassword: data.portalPassword,
      });
    }

    if (data.birthDate !== undefined) {
      await birthdayFaniSyncService.syncForEmployee(id, data.birthDate);
    }

    const refreshed = await this.repo.findById(id);
    return employeeToApi(refreshed ?? row);

  }



  async remove(id: string) {

    const row = await this.repo.findById(id);

    if (!row) throw new Error("NOT_FOUND");



    const history = await this.repo.countOperationalHistory(id);

    if (!canPhysicallyDeleteEmployee(history)) {

      throw new EmployeeHasOperationalHistoryError(history);

    }



    await this.repo.delete(id);

  }

}



export const employeeUseCase = new EmployeeUseCase();

