import { Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { FormsModule } from '@angular/forms';
import type { EmployeeType, PortalRequestType } from '../../models/api.models';
import { buildPortalRequestOptions } from '../../utils/build-portal-request-options.util';

export interface PortalRequestDialogContext {
  day: number;
  dateIso: string;
  employeeName: string;
  /** Dias selecionados (Ctrl+clique ou arrastar). Ausente = apenas `day`. */
  days?: number[];
  pendingRequest?: {
    type: PortalRequestType;
    label: string;
    requestId?: string;
  };
}

@Component({
  selector: 'app-portal-request-dialog',
  standalone: true,
  imports: [CommonModule, DialogModule, ButtonModule, TextareaModule, FormsModule],
  templateUrl: './portal-request-dialog.component.html',
  styleUrl: './portal-request-dialog.component.scss',
})
export class PortalRequestDialogComponent {
  readonly visible = input(false);
  readonly context = input<PortalRequestDialogContext | null>(null);
  readonly employeeType = input<EmployeeType>('PAO');
  readonly submitting = input(false);
  readonly mobile = input(false);

  readonly visibleChange = output<boolean>();
  readonly requestSubmit = output<{ type: PortalRequestType; notes?: string }>();
  readonly requestCancel = output<{ type: PortalRequestType; requestId?: string }>();

  readonly selectedType = signal<PortalRequestType | null>(null);
  readonly notes = signal('');

  readonly requestOptions = computed(() => buildPortalRequestOptions(this.employeeType()));

  readonly selectedDayCount = computed(() => {
    const ctx = this.context();
    if (!ctx) return 0;
    return this.selectedDays(ctx).length;
  });

  /** FA exige exatamente 2 dias consecutivos. */
  readonly canConfirm = computed(() => {
    const type = this.selectedType();
    if (!type) return false;
    if (type !== 'FA') return true;
    const ctx = this.context();
    if (!ctx) return false;
    const days = this.selectedDays(ctx);
    if (days.length !== 2) return false;
    const sorted = [...days].sort((a, b) => a - b);
    return sorted[1] === sorted[0]! + 1;
  });

  readonly faHint = computed(() => {
    if (this.selectedType() !== 'FA') return null;
    if (this.canConfirm()) return null;
    return 'Folga agrupada exige selecionar exatamente 2 dias consecutivos.';
  });

  onHide(): void {
    this.visibleChange.emit(false);
    this.selectedType.set(null);
    this.notes.set('');
  }

  pick(type: PortalRequestType): void {
    this.selectedType.set(type);
  }

  confirm(): void {
    const type = this.selectedType();
    if (!type || !this.canConfirm()) return;
    const trimmed = this.notes().trim();
    this.requestSubmit.emit(trimmed ? { type, notes: trimmed } : { type });
  }

  cancelPending(): void {
    const pending = this.context()?.pendingRequest;
    if (!pending) return;
    this.requestCancel.emit({
      type: pending.type,
      requestId: pending.requestId,
    });
  }

  isCancelMode(): boolean {
    return !!this.context()?.pendingRequest;
  }

  dialogTitle(): string {
    const ctx = this.context();
    if (!ctx) return 'Solicitar dia';
    const days = this.selectedDays(ctx);
    if (days.length > 1) {
      return `${days.length} dias — ${ctx.employeeName}`;
    }
    return `Dia ${String(ctx.day).padStart(2, '0')} — ${ctx.employeeName}`;
  }

  dateLabel(): string {
    const ctx = this.context();
    if (!ctx) return '';
    const days = this.selectedDays(ctx);
    if (days.length === 1) return ctx.dateIso;
    return days.map((d) => String(d).padStart(2, '0')).join(', ');
  }

  private selectedDays(ctx: PortalRequestDialogContext): number[] {
    if (ctx.days?.length) return [...ctx.days].sort((a, b) => a - b);
    return [ctx.day];
  }
}
