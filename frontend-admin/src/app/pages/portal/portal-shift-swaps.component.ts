import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { ShiftSwapService } from '../../services/shift-swap.service';
import { PortalService } from '../../services/portal.service';
import type { ShiftSwapRequest, ShiftSwapStatus } from '../../models/api.models';
import { formatShiftSwapSentence, swapCellLabel } from '../../utils/shift-swap-summary.util';

@Component({
  selector: 'app-portal-shift-swaps',
  standalone: true,
  imports: [CommonModule, CardModule, ButtonModule, TableModule, TagModule, ToastModule],
  providers: [MessageService],
  templateUrl: './portal-shift-swaps.component.html',
  styleUrl: './portal-shift-swaps.component.scss',
})
export class PortalShiftSwapsComponent implements OnInit {
  private readonly swapService = inject(ShiftSwapService);
  private readonly portalService = inject(PortalService);
  private readonly messages = inject(MessageService);

  readonly rows = signal<ShiftSwapRequest[]>([]);
  readonly employeeId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly actingId = signal<string | null>(null);

  readonly incoming = computed(() =>
    this.rows().filter(
      (r) => r.status === 'OFFERED' && r.targetEmployeeId === this.employeeId(),
    ),
  );

  readonly outgoing = computed(() =>
    this.rows().filter(
      (r) => r.requesterEmployeeId === this.employeeId() && r.status === 'OFFERED',
    ),
  );

  readonly history = computed(() =>
    this.rows().filter((r) => r.status !== 'OFFERED'),
  );

  ngOnInit(): void {
    this.portalService.getProfile().subscribe({
      next: (p) => {
        this.employeeId.set(p.employeeId);
        this.reload();
      },
      error: () => {
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: 'Não foi possível carregar o perfil.',
        });
      },
    });
  }

  reload(): void {
    this.loading.set(true);
    this.swapService.listMine().subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: 'Falha ao carregar trocas de turno.',
        });
      },
    });
  }

  cellLabel(code: string | null | undefined): string {
    return swapCellLabel(code);
  }

  swapLabel(row: ShiftSwapRequest): string {
    return formatShiftSwapSentence(row);
  }

  statusLabel(status: ShiftSwapStatus): string {
    switch (status) {
      case 'OFFERED':
        return 'Aguardando colaborador';
      case 'AWAITING_ADMIN':
        return 'Aguardando admin';
      case 'APPROVED':
        return 'Troca aceita';
      case 'REJECTED_BY_TARGET':
        return 'Recusada pelo colaborador';
      case 'REJECTED_BY_ADMIN':
        return 'Rejeitada pelo admin';
      case 'CANCELLED':
        return 'Cancelada';
      default:
        return status;
    }
  }

  statusSeverity(
    status: ShiftSwapStatus,
  ): 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' {
    switch (status) {
      case 'APPROVED':
        return 'success';
      case 'AWAITING_ADMIN':
        return 'info';
      case 'OFFERED':
        return 'warn';
      case 'REJECTED_BY_TARGET':
      case 'REJECTED_BY_ADMIN':
      case 'CANCELLED':
        return 'danger';
      default:
        return 'secondary';
    }
  }

  accept(row: ShiftSwapRequest): void {
    this.actingId.set(row.id);
    this.swapService.accept(row.id).subscribe({
      next: () => {
        this.actingId.set(null);
        this.messages.add({
          severity: 'success',
          summary: 'Troca aceita',
          detail: 'A troca foi aplicada na escala realizada.',
        });
        this.reload();
      },
      error: (err: { error?: { error?: string } }) => {
        this.actingId.set(null);
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: err.error?.error ?? 'Não foi possível aceitar.',
        });
      },
    });
  }

  reject(row: ShiftSwapRequest): void {
    this.actingId.set(row.id);
    this.swapService.rejectByTarget(row.id).subscribe({
      next: () => {
        this.actingId.set(null);
        this.messages.add({ severity: 'info', summary: 'Troca recusada' });
        this.reload();
      },
      error: (err: { error?: { error?: string } }) => {
        this.actingId.set(null);
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: err.error?.error ?? 'Não foi possível recusar.',
        });
      },
    });
  }

  cancel(row: ShiftSwapRequest): void {
    this.actingId.set(row.id);
    this.swapService.cancel(row.id).subscribe({
      next: () => {
        this.actingId.set(null);
        this.messages.add({ severity: 'info', summary: 'Oferta cancelada' });
        this.reload();
      },
      error: (err: { error?: { error?: string } }) => {
        this.actingId.set(null);
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: err.error?.error ?? 'Não foi possível cancelar.',
        });
      },
    });
  }
}
