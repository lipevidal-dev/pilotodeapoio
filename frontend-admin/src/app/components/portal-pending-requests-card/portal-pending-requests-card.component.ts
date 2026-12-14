import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { ConfirmationService, MessageService } from 'primeng/api';
import { PortalService } from '../../services/portal.service';
import { ScheduleRefreshService } from '../../services/schedule-refresh.service';
import { formatIsoDate } from '../../utils/date-format';
import { portalPendingRequestLabel } from '../../utils/portal-request.util';
import type { PendingPortalRequest, PortalRequestType } from '../../models/api.models';

/**
 * Cartão "Solicitações pendentes do portal" reutilizado nas páginas de
 * cadastro (Voos, Férias, Simulador, Curso, CMA, Outros). Mostra apenas os
 * tipos informados e permite aprovar/rejeitar — emitindo `decided` para o
 * pai recarregar a listagem principal.
 */
@Component({
  selector: 'app-portal-pending-requests-card',
  standalone: true,
  imports: [CommonModule, CardModule, TableModule, ButtonModule, TagModule],
  templateUrl: './portal-pending-requests-card.component.html',
  styleUrl: './portal-pending-requests-card.component.scss',
})
export class PortalPendingRequestsCardComponent implements OnInit {
  private readonly portalService = inject(PortalService);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly scheduleRefresh = inject(ScheduleRefreshService);

  /** Tipos de solicitação exibidos neste cartão (ex.: ['VOO']). */
  readonly types = input.required<PortalRequestType[]>();
  /** Filtro opcional por funcionário (mesmo filtro da listagem principal). */
  readonly filterEmployeeId = input('');

  /** Emitido após aprovar/rejeitar com sucesso. */
  readonly decided = output<void>();

  readonly loading = signal(false);
  readonly actionId = signal<string | null>(null);
  private readonly allRows = signal<PendingPortalRequest[]>([]);

  readonly rows = computed(() => {
    const allowed = new Set(this.types());
    const employeeId = this.filterEmployeeId();
    return this.allRows().filter(
      (row) => allowed.has(row.type) && (!employeeId || row.employeeId === employeeId),
    );
  });

  readonly formatDate = formatIsoDate;
  readonly requestLabel = portalPendingRequestLabel;

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.portalService.listPendingRequests().subscribe({
      next: (rows) => {
        this.allRows.set(rows);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: 'Falha ao carregar solicitações pendentes do portal.',
        });
      },
    });
  }

  approve(row: PendingPortalRequest): void {
    this.actionId.set(row.id);
    this.portalService
      .approveRequest({
        employeeId: row.employeeId,
        year: row.year,
        month: row.month,
        date: row.date,
        type: row.type,
      })
      .subscribe({
        next: () => {
          this.actionId.set(null);
          this.messages.add({ severity: 'success', summary: 'Aprovado', detail: 'Solicitação aprovada.' });
          this.reload();
          this.scheduleRefresh.notify();
          this.decided.emit();
        },
        error: (err: { error?: { error?: string } }) => {
          this.actionId.set(null);
          this.messages.add({
            severity: 'error',
            summary: 'Erro',
            detail: err.error?.error ?? 'Falha ao aprovar solicitação.',
          });
        },
      });
  }

  reject(row: PendingPortalRequest): void {
    this.confirm.confirm({
      message: `Rejeitar ${portalPendingRequestLabel(row.type)} de ${row.employee?.name ?? row.employeeId} em ${
        row.endDate && row.endDate !== row.date
          ? `${formatIsoDate(row.date)} – ${formatIsoDate(row.endDate)}`
          : formatIsoDate(row.date)
      }?`,
      header: 'Rejeitar solicitação',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Rejeitar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.actionId.set(row.id);
        this.portalService
          .rejectRequest({
            employeeId: row.employeeId,
            year: row.year,
            month: row.month,
            date: row.date,
            type: row.type,
          })
          .subscribe({
            next: () => {
              this.actionId.set(null);
              this.messages.add({ severity: 'success', summary: 'Rejeitado', detail: 'Solicitação rejeitada.' });
              this.reload();
              this.scheduleRefresh.notify();
              this.decided.emit();
            },
            error: (err: { error?: { error?: string } }) => {
              this.actionId.set(null);
              this.messages.add({
                severity: 'error',
                summary: 'Erro',
                detail: err.error?.error ?? 'Falha ao rejeitar solicitação.',
              });
            },
          });
      },
    });
  }

  isActionLoading(rowId: string): boolean {
    return this.actionId() === rowId;
  }
}
