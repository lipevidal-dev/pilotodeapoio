import { describe, expect, it } from 'vitest';
import {
  isEmployeeInInstructionOnDate,
  normalizeInstructionFields,
} from "../domain/employee/instruction-period.js";

describe('instruction-period', () => {
  it('dentro do período retorna true', () => {
    expect(
      isEmployeeInInstructionOnDate(
        { instructionStartDate: '2026-07-01', instructionEndDate: '2026-07-15' },
        '2026-07-10',
      ),
    ).toBe(true);
  });

  it('após o fim retorna false', () => {
    expect(
      isEmployeeInInstructionOnDate(
        { instructionStartDate: '2026-07-01', instructionEndDate: '2026-07-15' },
        '2026-07-16',
      ),
    ).toBe(false);
  });

  it('antes do início retorna false', () => {
    expect(
      isEmployeeInInstructionOnDate(
        { instructionStartDate: '2026-07-01', instructionEndDate: '2026-07-15' },
        '2026-06-30',
      ),
    ).toBe(false);
  });

  it('legado inInstruction sem datas', () => {
    expect(isEmployeeInInstructionOnDate({ inInstruction: true }, '2026-07-10')).toBe(true);
    expect(isEmployeeInInstructionOnDate({ inInstruction: false }, '2026-07-10')).toBe(false);
  });

  it('normalizeInstructionFields sincroniza flag ativa', () => {
    const normalized = normalizeInstructionFields({
      instructionStartDate: '2026-01-01',
      instructionEndDate: '2099-12-31',
    });
    expect(normalized.instructionStartDate).toBe('2026-01-01');
    expect(normalized.instructionEndDate).toBe('2099-12-31');
    expect(normalized.inInstruction).toBe(true);
  });
});
