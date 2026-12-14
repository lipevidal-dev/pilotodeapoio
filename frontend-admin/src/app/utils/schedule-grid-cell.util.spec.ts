import {
  isDeletableCell,
  isDraggableCell,
  isProtectedDeletableCell,
  isSelectableCell,
} from './schedule-grid-cell.util';
describe('schedule-grid-cell.util', () => {
  it('célula vazia é selecionável', () => {
    expect(isSelectableCell({ display: '', kind: 'empty' })).toBe(true);
    expect(isDraggableCell({ display: '', kind: 'empty' })).toBe(false);
  });

  it('célula T6 é arrastável', () => {
    expect(isDraggableCell({ display: 'T6', kind: 't6' })).toBe(true);
    expect(isSelectableCell({ display: 'T6', kind: 't6' })).toBe(false);
  });

  it('célula TI6 (instrução) é arrastável e deletável', () => {
    const cell = { display: 'TI6', kind: 'instruction-shift' as const };
    expect(isDraggableCell(cell)).toBe(true);
    expect(isDeletableCell(cell)).toBe(true);
    expect(isProtectedDeletableCell(cell)).toBe(false);
  });

  it('RA é deletável e arrastável como as demais pré-alocações', () => {
    const cell = { display: 'RA', kind: 'reuniao-assuntos' as const };
    expect(isDraggableCell(cell)).toBe(true);
    expect(isDeletableCell(cell)).toBe(true);
  });

  it('célula preenchida é deletável e férias não', () => {
    expect(isDeletableCell({ display: 'T6', kind: 't6' })).toBe(true);
    expect(isDeletableCell({ display: 'FER', kind: 'ferias' })).toBe(false);
    expect(isProtectedDeletableCell({ display: 'FP', kind: 'fp' })).toBe(true);
    expect(isProtectedDeletableCell({ display: 'T6', kind: 't6' })).toBe(false);
  });

  it('fullyEditable permite excluir férias e T9', () => {
    expect(isDeletableCell({ display: 'FER', kind: 'ferias' }, { fullyEditable: true })).toBe(true);
    expect(isDraggableCell({ display: 'FER', kind: 'ferias' }, { fullyEditable: true })).toBe(true);
    expect(isDeletableCell({ display: 'T9', kind: 'shift' }, { fullyEditable: true })).toBe(true);
  });

  it('FP em fim de semana é deletável e protegida', () => {
    const cell = { display: 'FP', kind: 'folga-weekend' as const, folgaBaseKind: 'fp' as const };
    expect(isDeletableCell(cell)).toBe(true);
    expect(isProtectedDeletableCell(cell)).toBe(true);
  });
});
