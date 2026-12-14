import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import type { PortalRequestType } from '../../models/api.models';

export interface PortalRequestApprovalContext {
  day: number;
  dateIso: string;
  employeeId: string;
  employeeName: string;
  type: PortalRequestType;
  typeLabel: string;
}

@Component({
  selector: 'app-portal-request-approval-dialog',
  standalone: true,
  imports: [CommonModule, DialogModule, ButtonModule],
  templateUrl: './portal-request-approval-dialog.component.html',
  styleUrl: './portal-request-approval-dialog.component.scss',
})
export class PortalRequestApprovalDialogComponent {
  readonly visible = input(false);
  readonly context = input<PortalRequestApprovalContext | null>(null);
  readonly submitting = input(false);

  readonly visibleChange = output<boolean>();
  readonly approved = output<void>();
  readonly rejected = output<void>();

  onHide(): void {
    this.visibleChange.emit(false);
  }

  dialogTitle(): string {
    const ctx = this.context();
    if (!ctx) return 'Aprovar solicitação';
    return `Solicitação — ${ctx.employeeName}`;
  }
}
