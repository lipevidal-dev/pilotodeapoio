import { Component, computed, effect, input, output, signal } from '@angular/core';

import { CommonModule } from '@angular/common';

import { ButtonModule } from 'primeng/button';

import { DialogModule } from 'primeng/dialog';


import type { EmployeeType, ManualAllocationType, Shift } from '../../models/api.models';

import { buildManualAllocationOptions } from '../../utils/build-manual-allocation-options.util';



export type ManualAllocationOption = ManualAllocationType;



export interface AllocationPopupContext {

  employeeName: string;

  employeeType: EmployeeType;

  startDay: number;

  endDay: number;

  /** Dias selecionados (Ctrl+clique); quando presente, pode haver intervalos não contíguos. */

  selectedDays?: number[];

}



@Component({

  selector: 'app-schedule-allocation-popup',

  standalone: true,

  imports: [CommonModule, DialogModule, ButtonModule],

  templateUrl: './schedule-allocation-popup.component.html',

  styleUrl: './schedule-allocation-popup.component.scss',

})

export class ScheduleAllocationPopupComponent {

  readonly visible = input(false);

  readonly context = input<AllocationPopupContext | null>(null);

  readonly year = input(2026);

  readonly month = input(1);

  readonly shifts = input<Shift[]>([]);



  readonly optionSelected = output<{ option: ManualAllocationOption; notes?: string; countsAsShift?: boolean }>();

  readonly closed = output<void>();



  readonly dialogVisible = signal(false);

  readonly selectedOption = signal<ManualAllocationOption | null>(null);
  readonly notes = signal('');
  readonly countsAsShift = signal(false);

  readonly selectOptions = computed(() => {
    const ctx = this.context();
    const employeeType = ctx?.employeeType ?? 'PAO';
    return buildManualAllocationOptions(this.shifts(), employeeType);
  });

  readonly shiftOptions = computed(() => this.selectOptions().filter((option) => this.isShift(option.key)));
  readonly operationalOptions = computed(() =>
    this.selectOptions().filter((option) => !this.isShift(option.key) && option.key !== 'CLEAR'),
  );

  isShift(key: ManualAllocationType): boolean {
    return ['ADM', 'FCF', 'T1', 'T2', 'T3', 'T4', 'T6', 'T7', 'T8', 'T9', 'T8_BLOCK'].includes(key);
  }

  optionClass(key: ManualAllocationType): string {
    if (key === 'CLEAR') return 'alloc-option--clear';
    if (this.isShift(key)) return 'alloc-option--shift';
    const classes: Partial<Record<ManualAllocationType, string>> = {
      FOLGA: 'alloc-option--folga', FS: 'alloc-option--fs', FA: 'alloc-option--fa', FP: 'alloc-option--fp',
      FANI: 'alloc-option--fani', VOO: 'alloc-option--voo', CURSO: 'alloc-option--curso', CURSO_ONLINE: 'alloc-option--curso-online',
      SIMULADOR: 'alloc-option--simulador', CMA: 'alloc-option--cma', OUTRO: 'alloc-option--outro',
      REUNIAO_ASSUNTOS: 'alloc-option--reuniao', ND: 'alloc-option--nd',
    };
    return classes[key] ?? 'alloc-option--other';
  }

  choose(key: ManualAllocationType): void {
    this.selectedOption.set(key);
  }

  hasNotesField(): boolean {
    const key = this.selectedOption();
    return !!key && key !== 'CLEAR' && !this.isShift(key) && key !== 'VOO';
  }

  isCourseSelected(): boolean {
    return this.selectedOption() === 'CURSO';
  }



  constructor() {

    effect(() => {

      this.dialogVisible.set(this.visible());

      if (this.visible()) {

        this.selectedOption.set(null);
        this.notes.set('');
        this.countsAsShift.set(false);

      }

    });

  }



  subtitle(): string {

    const ctx = this.context();

    if (!ctx) return '';

    const pad = (n: number) => String(n).padStart(2, '0');

    const monthStr = pad(this.month());

    if (ctx.selectedDays && ctx.selectedDays.length > 1) {

      const sorted = [...ctx.selectedDays].sort((a, b) => a - b);

      const isContiguous =

        sorted.length === ctx.endDay - ctx.startDay + 1 &&

        sorted[0] === ctx.startDay &&

        sorted[sorted.length - 1] === ctx.endDay;

      if (!isContiguous) {

        const labels = sorted.map((d) => pad(d)).join(', ');

        return `${ctx.employeeName} • dias ${labels}/${monthStr}`;

      }

    }

    if (ctx.startDay === ctx.endDay) {

      return `${ctx.employeeName} • ${pad(ctx.startDay)}/${monthStr}`;

    }

    return `${ctx.employeeName} • ${pad(ctx.startDay)}/${monthStr} até ${pad(ctx.endDay)}/${monthStr}`;

  }



  onDialogHide(): void {

    this.dialogVisible.set(false);

    this.closed.emit();

  }



  cancel(): void {

    this.onDialogHide();

  }



  apply(): void {

    const option = this.selectedOption();

    if (!option) return;

    const notes = this.notes().trim();
    this.optionSelected.emit({
      option,
      notes: notes || undefined,
      countsAsShift: this.isCourseSelected() && this.countsAsShift(),
    });

  }

}


