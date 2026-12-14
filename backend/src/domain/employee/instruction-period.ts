export interface InstructionPeriodFields {
  inInstruction?: boolean;
  instructionStartDate?: string | Date | null;
  instructionEndDate?: string | Date | null;
}

function toIsoDate(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

/** Funcionário em instrução na data informada (yyyy-mm-dd). */
export function isEmployeeInInstructionOnDate(
  employee: InstructionPeriodFields,
  isoDate: string,
): boolean {
  const start = toIsoDate(employee.instructionStartDate);
  const end = toIsoDate(employee.instructionEndDate);

  if (start) {
    if (isoDate < start) return false;
    if (end && isoDate > end) return false;
    return true;
  }

  // Legado: flag booleana sem período cadastrado.
  return Boolean(employee.inInstruction);
}

export function todayIsoUtc(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Sincroniza flag `inInstruction` com o período (referência = hoje UTC). */
export function resolveInstructionActiveFlag(
  employee: InstructionPeriodFields,
  referenceDate = todayIsoUtc(),
): boolean {
  return isEmployeeInInstructionOnDate(employee, referenceDate);
}

export function normalizeInstructionFields(input: {
  instructionStartDate?: string | null;
  instructionEndDate?: string | null;
  inInstruction?: boolean;
}): {
  instructionStartDate: string | null;
  instructionEndDate: string | null;
  inInstruction: boolean;
} {
  const start = toIsoDate(input.instructionStartDate);
  const end = toIsoDate(input.instructionEndDate);

  if (!start && !end) {
    return {
      instructionStartDate: null,
      instructionEndDate: null,
      inInstruction: Boolean(input.inInstruction),
    };
  }

  const profile: InstructionPeriodFields = {
    instructionStartDate: start,
    instructionEndDate: end,
  };

  return {
    instructionStartDate: start,
    instructionEndDate: end,
    inInstruction: resolveInstructionActiveFlag(profile),
  };
}
