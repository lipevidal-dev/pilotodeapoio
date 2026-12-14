export interface InstructionPeriodFields {
  inInstruction?: boolean;
  instructionStartDate?: string | null;
  instructionEndDate?: string | null;
}

function toIsoDate(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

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

  return Boolean(employee.inInstruction);
}

export function validateInstructionPeriodInput(
  start: Date | null,
  end: Date | null,
): string | null {
  if (!start && !end) return null;
  if (!start) return 'Informe a data de início do período de instrução.';
  if (!end) return 'Informe a data fim do período de instrução.';
  if (end < start) return 'A data fim deve ser igual ou posterior à data de início.';
  return null;
}
