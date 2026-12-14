import { Component, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { FormsModule } from '@angular/forms';
import { swapCellLabel } from '../../utils/shift-swap-summary.util';

export type ShiftSwapDialogMode =
  | 'offer'
  | 'offer_self'
  | 'respond'
  | 'cancel'
  | 'awaiting_peer'
  | 'awaiting_admin'
  | 'admin_approve';

export interface ShiftSwapDialogContext {
  mode: ShiftSwapDialogMode;
  day: number;
  dateIso: string;
  swapId?: string;
  targetEmployeeId?: string;
  targetName: string;
  targetShiftCode: string;
  requesterName?: string;
  requesterShiftCode?: string;
  ownShiftCode?: string;
  /** SELF */
  kind?: 'PEER' | 'SELF';
  sourceDate?: string;
  targetDate?: string;
  pairLength?: number;
  sourceDates?: string[];
  targetDates?: string[];
  sourceLabel?: string;
  targetLabel?: string;
}

@Component({
  selector: 'app-shift-swap-dialog',
  standalone: true,
  imports: [CommonModule, DialogModule, ButtonModule, TextareaModule, FormsModule],
  templateUrl: './shift-swap-dialog.component.html',
  styleUrl: './shift-swap-dialog.component.scss',
})
export class ShiftSwapDialogComponent {
  readonly visible = input(false);
  readonly context = input<ShiftSwapDialogContext | null>(null);
  readonly submitting = input(false);
  readonly mobile = input(false);

  readonly visibleChange = output<boolean>();
  readonly offerSubmit = output<{ notes?: string }>();
  readonly accept = output<void>();
  readonly reject = output<void>();
  readonly cancel = output<void>();
  readonly adminApprove = output<void>();
  readonly adminReject = output<void>();

  readonly notes = signal('');

  onHide(): void {
    this.visibleChange.emit(false);
    this.notes.set('');
  }

  dialogTitle(): string {
    const mode = this.context()?.mode;
    switch (mode) {
      case 'offer':
        return 'Ofertar troca';
      case 'offer_self':
        return 'Realocar na própria escala';
      case 'respond':
        return 'Solicitação de troca';
      case 'cancel':
        return 'Troca ofertada';
      case 'awaiting_peer':
        return 'Troca aguardando colaborador';
      case 'awaiting_admin':
        return 'Aguardando admin';
      case 'admin_approve':
        return 'Aprovar troca APAO';
      default:
        return 'Troca de turno';
    }
  }

  confirmOffer(): void {
    const trimmed = this.notes().trim();
    this.offerSubmit.emit(trimmed ? { notes: trimmed } : {});
  }

  cellLabel(code: string | null | undefined): string {
    return swapCellLabel(code);
  }
}
