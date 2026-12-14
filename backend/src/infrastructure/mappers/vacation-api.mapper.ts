import type { Employee, Vacation } from "@prisma/client";
import { isoDateKey } from "../../domain/rules/date-keys.js";

export interface VacationApiRecord {
  id: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  notes: string | null;
  thirteenthAdvanceRequested: boolean;
  thirteenthAdvanceStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
  sellTenDaysRequested: boolean;
  sellTenDaysStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: string;
    name: string;
    type: string;
    active: boolean;
  };
}

type VacationRow = Vacation & { employee?: Employee };

export function vacationToApi(row: VacationRow): VacationApiRecord {
  return {
    id: row.id,
    employeeId: row.employeeId,
    startDate: isoDateKey(row.startDate),
    endDate: isoDateKey(row.endDate),
    status: row.status,
    notes: row.notes,
    thirteenthAdvanceRequested: row.thirteenthAdvanceRequested,
    thirteenthAdvanceStatus: row.thirteenthAdvanceStatus,
    sellTenDaysRequested: row.sellTenDaysRequested,
    sellTenDaysStatus: row.sellTenDaysStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    employee: row.employee
      ? {
          id: row.employee.id,
          name: row.employee.name,
          type: row.employee.type,
          active: row.employee.active,
        }
      : undefined,
  };
}
