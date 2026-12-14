import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ScheduleGridComponent } from './schedule-grid.component';
import type { ScheduleGridData } from '../../models/schedule-grid.models';

function minimalGrid(): ScheduleGridData {
  return {
    year: 2026,
    month: 7,
    daysInMonth: 3,
    dayNumbers: [1, 2, 3],
    weekdayLabels: ['Qua', 'Qui', 'Sex'],
    groups: [
      {
        type: 'PAO',
        label: 'PAO',
        rows: [
          {
            employeeId: 'emp-1',
            name: 'PAO Test',
            type: 'PAO',
            cells: [
              { display: 'T6', kind: 't6' },
              { display: '', kind: 'empty' },
              { display: 'ND', kind: 'nd' },
            ],
            summary: {
              t6: 1,
              t7: 0,
              t8: 0,
              nd: 1,
              turnos: 1,
              diasTrabalhados: 1,
              folgas: 0,
              folgaSocial: 0,
              folgaSocialOk: false,
              fa: 0,
              fani: 0,
              fp: 0,
              ferias: 0,
              vooDisp: 0,
              disponivel: 1,
              maxConsec: 1,
              status: 'OK',
              statusReason: null,
              voos: 0,
              simuladores: 0,
              cursos: 0,
              cma: 0,
              cursosComoTurno: 0,
              outros: 0,
            },
          },
        ],
      },
    ],
  };
}

describe('ScheduleGridComponent — edição interativa 8.1A', () => {
  let fixture: ComponentFixture<ScheduleGridComponent>;

  beforeEach(async () => {
    localStorage.removeItem('escala.previousDaysCollapsed');
    await TestBed.configureTestingModule({
      imports: [ScheduleGridComponent],
      providers: [provideNoopAnimations()],
    }).compileComponents();
    fixture = TestBed.createComponent(ScheduleGridComponent);
    fixture.componentRef.setInput('grid', minimalGrid());
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
  });

  it('3. drag-select em célula vazia abre seleção', () => {
    const comp = fixture.componentInstance;
    const emitted: unknown[] = [];
    comp.selectionCompleted.subscribe((v) => emitted.push(v));
    comp.onCellMouseDown(
      { button: 0, preventDefault: () => {} } as MouseEvent,
      'emp-1',
      2,
      { display: '', kind: 'empty' },
    );
    comp.onCellMouseEnter('emp-1', 3, 2);
    comp.onDocumentMouseUp();
    expect(emitted.length).toBe(1);
  });

  it('mostra seis dias anteriores somente para consulta e preferência separada do nome', () => {
    const previous = minimalGrid();
    previous.month = 6;
    previous.dayNumbers = Array.from({ length: 30 }, (_, i) => i + 1);
    previous.weekdayLabels = previous.dayNumbers.map(() => 'Seg');
    previous.groups[0].rows[0].cells = previous.dayNumbers.map(() => ({ display: 'T7', kind: 't7' }));
    fixture.componentRef.setInput('previousGrid', previous);
    fixture.componentRef.setInput('preferredShifts', new Map([['emp-1', 'T6']]));
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('thead .previous-month-cell').length).toBe(6);
    expect(el.querySelector('thead .previous-month-cell')?.textContent).toContain('25/6');
    expect(el.querySelector('.emp-pref')?.textContent).toContain('T6');
    expect(el.querySelector('.emp-name')?.textContent).toBe('PAO Test');
    const selected = jasmine.createSpy('selected');
    fixture.componentInstance.selectionCompleted.subscribe(selected);
    const oldCell = el.querySelector('tbody td.previous-month-cell')!;
    oldCell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    oldCell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.componentInstance.onDocumentMouseUp();
    expect(selected).not.toHaveBeenCalled();
    expect(fixture.componentInstance.grid().dayNumbers).toEqual([1, 2, 3]);
    fixture.componentRef.setInput('previousGrid', null);
    fixture.componentRef.setInput('preferredShifts', null);
    fixture.detectChanges();
    expect(el.querySelector('.previous-month-cell')).toBeNull();
    expect(el.querySelector('.emp-pref')).toBeNull();
  });

  it('recolhe e restaura os 6 dias anteriores pelo botão acima da divisória', () => {
    const previous = minimalGrid();
    previous.month = 12;
    previous.dayNumbers = Array.from({ length: 31 }, (_, i) => i + 1);
    previous.weekdayLabels = previous.dayNumbers.map(() => 'Seg');
    previous.groups[0].rows[0].cells = previous.dayNumbers.map(() => ({ display: 'T7', kind: 't7' }));
    fixture.componentRef.setInput('previousGrid', previous);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const toggle = el.querySelector<HTMLButtonElement>('.prev-days-toggle');
    expect(toggle).toBeTruthy();
    expect(el.querySelectorAll('thead .previous-month-cell').length).toBe(6);
    expect(el.querySelector('thead th[data-month-start]')?.textContent).toContain('01');
    toggle!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('thead .previous-month-cell').length).toBe(0);
    expect(el.querySelector('.prev-days-toggle')?.getAttribute('title')).toContain('Mostrar');
    el.querySelector<HTMLButtonElement>('.prev-days-toggle')!.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('thead .previous-month-cell').length).toBe(6);
  });

  it('2. célula preenchida não inicia drag-select', () => {
    const comp = fixture.componentInstance;
    const emitted: unknown[] = [];
    comp.selectionCompleted.subscribe((v) => emitted.push(v));
    comp.onCellMouseDown(
      { button: 0, preventDefault: () => {} } as MouseEvent,
      'emp-1',
      1,
      { display: 'T6', kind: 't6' },
    );
    comp.onDocumentMouseUp();
    expect(emitted.length).toBe(0);
  });

  it('1. drag em célula preenchida emite manual-move', () => {
    const comp = fixture.componentInstance;
    const moves: unknown[] = [];
    comp.moveRequested.subscribe((v) => moves.push(v));
    comp.onDragStart(
      {
        stopPropagation: () => {},
        dataTransfer: { setData: () => {}, effectAllowed: 'move', setDragImage: () => {} },
        currentTarget: document.createElement('td'),
      } as unknown as DragEvent,
      'emp-1',
      1,
      { display: 'T6', kind: 't6' },
    );
    comp.onDrop(
      { preventDefault: () => {}, stopPropagation: () => {} } as DragEvent,
      'emp-1',
      2,
    );
    expect(moves.length).toBe(1);
    expect(moves[0]).toEqual({
      source: { employeeId: 'emp-1', day: 1 },
      target: { employeeId: 'emp-1', day: 2 },
    });
  });

  it('4. Ctrl+clique multi-select emite ao soltar Control', () => {
    const grid = minimalGrid();
    grid.groups[0]!.rows[0]!.cells = [
      { display: '', kind: 'empty' },
      { display: '', kind: 'empty' },
      { display: '', kind: 'empty' },
    ];
    fixture.componentRef.setInput('grid', grid);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const emitted: unknown[] = [];
    comp.selectionCompleted.subscribe((v) => emitted.push(v));
    const ctrlDown = { button: 0, preventDefault: () => {}, ctrlKey: true } as MouseEvent;

    comp.onCellMouseDown(ctrlDown, 'emp-1', 1, { display: '', kind: 'empty' });
    comp.onCellMouseDown(ctrlDown, 'emp-1', 3, { display: '', kind: 'empty' });
    comp.onDocumentKeyUp({ key: 'Control' } as KeyboardEvent);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual({
      employeeId: 'emp-1',
      employeeName: 'PAO Test',
      employeeType: 'PAO',
      startDay: 1,
      endDay: 3,
      days: [1, 3],
    });
  });

  it('Ctrl+clique em requestMode na própria linha emite ao soltar Control', () => {
    const grid = minimalGrid();
    grid.groups[0]!.rows[0]!.cells = [
      { display: '', kind: 'empty' },
      { display: '', kind: 'empty' },
      { display: '', kind: 'empty' },
    ];
    fixture.componentRef.setInput('grid', grid);
    fixture.componentRef.setInput('editable', false);
    fixture.componentRef.setInput('requestMode', true);
    fixture.componentRef.setInput('requestEmployeeId', 'emp-1');
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const emitted: unknown[] = [];
    comp.selectionCompleted.subscribe((v) => emitted.push(v));
    const ctrlDown = { button: 0, preventDefault: () => {}, ctrlKey: true } as MouseEvent;

    comp.onCellMouseDown(ctrlDown, 'emp-1', 1, { display: '', kind: 'empty' });
    comp.onCellMouseDown(ctrlDown, 'emp-1', 3, { display: '', kind: 'empty' });
    comp.onDocumentKeyUp({ key: 'Control' } as KeyboardEvent);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual({
      employeeId: 'emp-1',
      employeeName: 'PAO Test',
      employeeType: 'PAO',
      startDay: 1,
      endDay: 3,
      days: [1, 3],
    });
  });

  it('requestMode ignora Ctrl+clique em linha de outro colaborador', () => {
    const grid = minimalGrid();
    grid.groups.push({
      type: 'APAO',
      label: 'APAO',
      rows: [
        {
          employeeId: 'emp-2',
          name: 'APAO Test',
          type: 'APAO',
          cells: [
            { display: '', kind: 'empty' },
            { display: '', kind: 'empty' },
            { display: '', kind: 'empty' },
          ],
          summary: grid.groups[0]!.rows[0]!.summary,
        },
      ],
    });
    fixture.componentRef.setInput('grid', grid);
    fixture.componentRef.setInput('editable', false);
    fixture.componentRef.setInput('requestMode', true);
    fixture.componentRef.setInput('requestEmployeeId', 'emp-1');
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    const emitted: unknown[] = [];
    comp.selectionCompleted.subscribe((v) => emitted.push(v));
    const ctrlDown = { button: 0, preventDefault: () => {}, ctrlKey: true } as MouseEvent;

    comp.onCellMouseDown(ctrlDown, 'emp-2', 1, { display: '', kind: 'empty' });
    comp.onDocumentKeyUp({ key: 'Control' } as KeyboardEvent);

    expect(emitted.length).toBe(0);
  });

  it('destaca células selecionadas', () => {
    const comp = fixture.componentInstance;
    comp.onCellMouseDown(
      { button: 0, preventDefault: () => {} } as MouseEvent,
      'emp-1',
      2,
      { display: '', kind: 'empty' },
    );
    comp.onCellMouseEnter('emp-1', 2, 1);
    expect(comp.isCellHighlighted('emp-1', 2)).toBe(true);
  });

  it('5. Shift+clique multi-select em células preenchidas emite ao soltar Shift', () => {
    const comp = fixture.componentInstance;
    const emitted: unknown[] = [];
    comp.deletionSelectionCompleted.subscribe((v) => emitted.push(v));
    const shiftDown = { button: 0, preventDefault: () => {}, shiftKey: true } as MouseEvent;

    comp.onCellMouseDown(shiftDown, 'emp-1', 1, { display: 'T6', kind: 't6' });
    comp.onCellMouseDown(shiftDown, 'emp-1', 3, { display: 'ND', kind: 'nd' });
    comp.onDocumentKeyUp({ key: 'Shift' } as KeyboardEvent);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual({
      employeeId: 'emp-1',
      employeeName: 'PAO Test',
      startDay: 1,
      endDay: 3,
      days: [1, 3],
      cells: [
        { day: 1, display: 'T6', kind: 't6', folgaBaseKind: undefined },
        { day: 3, display: 'ND', kind: 'nd', folgaBaseKind: undefined },
      ],
    });
  });

  it('destaca células marcadas para exclusão', () => {
    const comp = fixture.componentInstance;
    comp.onCellMouseDown(
      { button: 0, preventDefault: () => {}, shiftKey: true } as MouseEvent,
      'emp-1',
      1,
      { display: 'T6', kind: 't6' },
    );
    expect(comp.isCellDeleteHighlighted('emp-1', 1)).toBe(true);
  });

  it('ícone de cobertura usa o dia correto do mês', () => {
    const comp = fixture.componentInstance;
    fixture.componentRef.setInput('auditTotals', {
      totalPaos: 1,
      totalApaos: 0,
      totalTurnos: 0,
      totalDiasTrabalhados: 0,
      totalFolgas: 0,
      totalFolgaSocial: 0,
      totalFp: 0,
      totalFani: 0,
      totalFerias: 0,
      totalVoos: 0,
      totalVooDisp: 0,
      coverageT6: 90,
      coverageT7: 80,
      coverageT8: 100,
      coverageGapDays: {
        19: ['T7'],
      },
      coverageSurplusDays: {
        13: ['T6'],
      },
    });
    fixture.detectChanges();
    expect(comp.hasCoverageGap(19)).toBe(true);
    expect(comp.hasCoverageGap(13)).toBe(false);
    expect(comp.coverageGapTooltip(19)).toContain('T7');
    expect(comp.hasCoverageSurplus(13)).toBe(true);
    expect(comp.hasCoverageSurplus(19)).toBe(false);
    expect(comp.coverageSurplusTooltip(13)).toContain('T6');
  });
});
