import {
  formatApprovedSwapHover,
  formatShiftSwapSentence,
  isNoOpSelfSwapRow,
  swapCellLabel,
} from './shift-swap-summary.util';
import type { ShiftSwapRequest } from '../models/api.models';

function base(partial: Partial<ShiftSwapRequest>): ShiftSwapRequest {
  return {
    id: 's1',
    scheduleMonthId: 'm1',
    kind: 'PEER',
    year: 2026,
    month: 12,
    date: '2026-12-13',
    targetDate: '2026-12-11',
    pairLength: 1,
    requesterDates: ['2026-12-13'],
    targetDates: ['2026-12-11'],
    requesterEmployeeId: 'a',
    requesterName: 'Fulano',
    requesterShiftCode: 'T6',
    targetEmployeeId: 'b',
    targetName: 'Ciclano',
    targetShiftCode: '',
    status: 'APPROVED',
    notes: null,
    createdAt: '2026-12-09T00:00:00.000Z',
    respondedAt: null,
    resolvedAt: '2026-12-09T00:00:00.000Z',
    ...partial,
  };
}

describe('shift-swap-summary', () => {
  it('rotula vazio como dia em branco', () => {
    expect(swapCellLabel('')).toBe('dia em branco');
    expect(swapCellLabel('—')).toBe('dia em branco');
    expect(swapCellLabel('T6+')).toBe('T6+dia em branco');
  });

  it('hover da troca aceita descreve o que foi trocado', () => {
    expect(formatApprovedSwapHover(base({}))).toBe(
      'Troca aceita\nFulano trocou os dias (13=T6) com Ciclano (11=dia em branco).',
    );
  });

  it('monta a frase do histórico admin', () => {
    expect(formatShiftSwapSentence(base({}))).toBe(
      'Fulano trocou os dias (13=T6) com Ciclano (11=dia em branco).',
    );
    expect(
      formatShiftSwapSentence(
        base({
          requesterDates: ['2026-12-13', '2026-12-14', '2026-12-15'],
          targetDates: ['2026-12-11', '2026-12-12', '2026-12-16'],
          requesterShiftCode: 'T6+T7+',
          targetShiftCode: 'T3+T7+',
        }),
      ),
    ).toBe(
      'Fulano trocou os dias (13=T6,14=T7,15=dia em branco) com Ciclano (11=T3,12=T7,16=dia em branco).',
    );
  });

  it('detecta SELF no-op', () => {
    expect(
      isNoOpSelfSwapRow(
        base({
          kind: 'SELF',
          targetEmployeeId: 'a',
          targetName: 'Fulano',
          date: '2026-12-05',
          targetDate: '2026-12-05',
          requesterDates: ['2026-12-05'],
          targetDates: ['2026-12-05'],
        }),
      ),
    ).toBe(true);
    expect(
      isNoOpSelfSwapRow(
        base({
          kind: 'SELF',
          targetEmployeeId: 'a',
          targetName: 'Fulano',
          requesterDates: ['2026-12-05'],
          targetDates: ['2026-12-06'],
        }),
      ),
    ).toBe(false);
  });
});
