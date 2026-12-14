import { z } from "zod";



const employeeTypeEnum = z.enum(["PAO", "APAO"]);

const birthDateField = z

  .string()

  .regex(/^\d{4}-\d{2}-\d{2}$/, "birthDate deve ser yyyy-mm-dd")

  .optional()

  .nullable();



const isoDateArray = z

  .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))

  .optional()

  .default([]);



const shiftIdArray = z.array(z.string().uuid()).optional().default([]);

const preferredShiftIdArray = z.array(z.string().uuid()).optional().default([]);

const specificShiftRequestSchema = z
  .object({
    shiftId: z.string().uuid(),
    year: z.number().int().min(2000).max(2100).optional().nullable(),
    month: z.number().int().min(1).max(12).optional().nullable(),
    dayOfMonth: z.number().int().min(1).max(31).optional().nullable(),
    weekday: z.number().int().min(0).max(6).optional().nullable(),
  })
  .superRefine((row, ctx) => {
    const hasDay = row.dayOfMonth != null;
    const hasWeekday = row.weekday != null;
    if (hasDay === hasWeekday) {
      ctx.addIssue({
        code: "custom",
        message: "Informe dayOfMonth ou weekday (exclusivo)",
        path: ["dayOfMonth"],
      });
    }
  });

const specificShiftRequestArray = z.array(specificShiftRequestSchema).optional().default([]);

const fcfScheduleEntrySchema = z.object({
  shiftId: z.string().uuid(),
  weekday: z.number().int().min(0).max(6),
});

const fcfScheduleArray = z.array(fcfScheduleEntrySchema).optional().default([]);

function refineInstructionPeriod(
  data: {
    instructionStartDate?: string | null;
    instructionEndDate?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  const start = data.instructionStartDate ?? null;
  const end = data.instructionEndDate ?? null;
  if (!start && !end) return;
  if (!start) {
    ctx.addIssue({
      code: "custom",
      message: "Informe a data de início do período de instrução",
      path: ["instructionStartDate"],
    });
    return;
  }
  if (!end) {
    ctx.addIssue({
      code: "custom",
      message: "Informe a data fim do período de instrução",
      path: ["instructionEndDate"],
    });
    return;
  }
  if (end < start) {
    ctx.addIssue({
      code: "custom",
      message: "A data fim deve ser igual ou posterior à data de início",
      path: ["instructionEndDate"],
    });
  }
}

function refineFcfSchedule(
  data: { isFcf?: boolean; fcfSchedule?: Array<{ shiftId: string; weekday: number }> },
  ctx: z.RefinementCtx,
): void {
  const schedule = data.fcfSchedule ?? [];
  if (schedule.length === 0) return;
  const weekdays = schedule.map((r) => r.weekday);
  if (weekdays.length !== new Set(weekdays).size) {
    ctx.addIssue({
      code: "custom",
      message: "Cada dia da semana pode aparecer apenas uma vez na alocação FCF",
      path: ["fcfSchedule"],
    });
  }
}



function rejectDuplicateShiftIds(ids: string[], path: string) {
  return ids.length === new Set(ids).size
    ? true
    : { message: "IDs de turno duplicados", path: [path] };
}

function rejectRestrictedPreferredOverlap(
  restrictedShiftIds: string[],
  preferredShiftIds: string[],
) {
  const restricted = new Set(restrictedShiftIds);
  const overlap = preferredShiftIds.some((id) => restricted.has(id));
  return overlap
    ? {
        message: "Turno não pode estar em restrição e preferência ao mesmo tempo",
        path: ["preferredShiftIds"],
      }
    : true;
}



const portalLoginField = z
  .string()
  .trim()
  .min(3, "Login deve ter ao menos 3 caracteres")
  .max(20, "Login deve ter no máximo 20 caracteres")
  .regex(/^[a-zA-Z0-9._@-]+$/, "Login contém caracteres inválidos")
  .optional()
  .nullable();

const portalPasswordField = z
  .string()
  .min(6, "Senha deve ter ao menos 6 caracteres")
  .max(20, "Senha deve ter no máximo 20 caracteres")
  .optional()
  .nullable();

function refinePortalAccess(
  data: { portalLogin?: string | null; portalPassword?: string | null },
  ctx: z.RefinementCtx,
  mode: "create" | "update",
): void {
  const login = data.portalLogin?.trim();
  const password = data.portalPassword?.trim();
  if (!login) return;
  if (mode === "create" && !password) {
    ctx.addIssue({
      code: "custom",
      message: "Informe a senha ao definir login do portal",
      path: ["portalPassword"],
    });
  }
}

export const createEmployeeSchema = z

  .object({

    name: z.string().min(1).max(200),

    roleId: z.string().uuid().optional(),

    type: employeeTypeEnum.optional(),

    birthDate: birthDateField,

    seniorityNumber: z.number().int().positive().optional(),

    active: z.boolean().optional().default(true),
    inactiveAt: birthDateField,

    noFlightDates: isoDateArray,

    restrictedShiftIds: shiftIdArray,

    preferredShiftIds: preferredShiftIdArray,

    specificShiftRequests: specificShiftRequestArray,

    isFcf: z.boolean().optional().default(false),

    fcfSchedule: fcfScheduleArray,

    inInstruction: z.boolean().optional().default(false),

    instructionStartDate: birthDateField,

    instructionEndDate: birthDateField,

    manualScheduleOnly: z.boolean().optional().default(false),

    isCmte: z.boolean().optional().default(false),

    portalLogin: portalLoginField,

    portalPassword: portalPasswordField,

  })

  .refine((d) => Boolean(d.roleId || d.type), {

    message: "Informe roleId ou type",

    path: ["roleId"],

  })

  .refine((d) => rejectDuplicateShiftIds(d.restrictedShiftIds, "restrictedShiftIds"), {

    message: "IDs de turno duplicados",

    path: ["restrictedShiftIds"],

  })

  .refine((d) => rejectDuplicateShiftIds(d.preferredShiftIds, "preferredShiftIds"), {

    message: "IDs de turno duplicados",

    path: ["preferredShiftIds"],

  })

  .refine((d) => rejectRestrictedPreferredOverlap(d.restrictedShiftIds, d.preferredShiftIds))

  .superRefine((d, ctx) => refineFcfSchedule(d, ctx))
  .superRefine((d, ctx) => refinePortalAccess(d, ctx, "create"))
  .superRefine((d, ctx) =>
    refineInstructionPeriod(
      {
        instructionStartDate: d.instructionStartDate,
        instructionEndDate: d.instructionEndDate,
      },
      ctx,
    ),
  );



export const updateEmployeeSchema = z

  .object({

    name: z.string().min(1).max(200).optional(),

    roleId: z.string().uuid().optional(),

    type: employeeTypeEnum.optional(),

    birthDate: birthDateField,

    seniorityNumber: z.number().int().positive().optional().nullable(),

    active: z.boolean().optional(),
    inactiveAt: birthDateField,

    noFlightDates: isoDateArray.optional(),

    restrictedShiftIds: shiftIdArray.optional(),

    preferredShiftIds: preferredShiftIdArray.optional(),

    specificShiftRequests: specificShiftRequestArray.optional(),

    isFcf: z.boolean().optional(),

    fcfSchedule: fcfScheduleArray.optional(),

    inInstruction: z.boolean().optional(),

    instructionStartDate: birthDateField,

    instructionEndDate: birthDateField,

    manualScheduleOnly: z.boolean().optional(),

    isCmte: z.boolean().optional(),

    portalLogin: portalLoginField,

    portalPassword: portalPasswordField,

  })

  .superRefine((d, ctx) => {
    if (d.restrictedShiftIds && !rejectDuplicateShiftIds(d.restrictedShiftIds, "restrictedShiftIds")) {
      ctx.addIssue({
        code: "custom",
        message: "IDs de turno duplicados",
        path: ["restrictedShiftIds"],
      });
    }
    if (d.preferredShiftIds && !rejectDuplicateShiftIds(d.preferredShiftIds, "preferredShiftIds")) {
      ctx.addIssue({
        code: "custom",
        message: "IDs de turno duplicados",
        path: ["preferredShiftIds"],
      });
    }
    if (d.restrictedShiftIds && d.preferredShiftIds) {
      const overlap = rejectRestrictedPreferredOverlap(d.restrictedShiftIds, d.preferredShiftIds);
      if (overlap !== true) {
        ctx.addIssue({ code: "custom", message: overlap.message, path: ["preferredShiftIds"] });
      }
    }
    refineFcfSchedule(
      {
        isFcf: d.isFcf,
        fcfSchedule: d.fcfSchedule,
      },
      ctx,
    );
    refinePortalAccess(d, ctx, "update");
    refineInstructionPeriod(
      {
        instructionStartDate: d.instructionStartDate,
        instructionEndDate: d.instructionEndDate,
      },
      ctx,
    );
  });



export type CreateEmployeeBody = z.infer<typeof createEmployeeSchema>;

export type UpdateEmployeeBody = z.infer<typeof updateEmployeeSchema>;

