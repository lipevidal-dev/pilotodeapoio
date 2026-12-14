import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ConfirmationService, MessageService } from 'primeng/api';
import { VacationService } from '../../../services/vacation.service';
import { PortalService } from '../../../services/portal.service';
import { ScheduleRefreshService } from '../../../services/schedule-refresh.service';
import { EmployeeOccupancyService } from '../../../services/employee-occupancy.service';
import { EmployeeService } from '../../../services/employee.service';
import type { DayOccupancyMap } from '../../../utils/employee-occupancy.util';
import { sortEmployeesBySeniority } from '../../../utils/employee-sort.util';
import { OperationalCalendarComponent } from '../../../components/operational-calendar/operational-calendar.component';
import { CadastroEmployeeFilterComponent } from '../../../components/cadastro-employee-filter/cadastro-employee-filter.component';
import { filterCadastroRowsByEmployee } from '../../../utils/cadastro-list-filter.util';
import {
  batchDeleteDetail,
  batchResultDetail,
  batchResultSeverity,
} from '../../../utils/batch-result.util';
import { formatIsoDate } from '../../../utils/date-format';
import {
  datesToContinuousPeriods,
  eachDayInRange,
  formatPeriodsSummaryPt,
} from '../../../utils/date-range-utils';
import type { Employee, PendingPortalRequest, PortalRequestType, UpdateVacationPayload, Vacation } from '../../../models/api.models';

type VacationCalendarItem = {
  id: string;
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  status: 'PENDING' | 'APPROVED';
  notes?: string | null;
  thirteenthAdvanceRequested: boolean;
  thirteenthAdvanceStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  sellTenDaysRequested: boolean;
  sellTenDaysStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  source: 'vacation' | 'portal-request';
  vacation?: Vacation;
};

@Component({
  selector: 'app-vacations',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ButtonModule,
    DialogModule,
    SelectModule,
    TextareaModule,
    OperationalCalendarComponent,
    CadastroEmployeeFilterComponent,
  ],
  templateUrl: './vacations.component.html',
  styleUrls: ['../cadastros-shared.scss', './vacations.component.scss'],
})
export class VacationsComponent implements OnInit {
  private readonly service = inject(VacationService);
  private readonly portalService = inject(PortalService);
  private readonly employeeService = inject(EmployeeService);
  private readonly messages = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);
  private readonly scheduleRefresh = inject(ScheduleRefreshService);
  private readonly occupancyService = inject(EmployeeOccupancyService);

  readonly pendingTypes: PortalRequestType[] = ['FERIAS'];
  readonly rows = signal<Vacation[]>([]);
  readonly pendingRows = signal<PendingPortalRequest[]>([]);
  readonly employees = signal<Employee[]>([]);
  readonly filterEmployeeId = signal('');
  readonly filteredRows = computed(() =>
    filterCadastroRowsByEmployee(
      this.rows(),
      this.filterEmployeeId(),
      (row) => row.employeeId,
    ),
  );
  readonly calendarItems = computed<VacationCalendarItem[]>(() => {
    const employeeId = this.filterEmployeeId();
    const approved = this.rows().map((row) => ({
      id: row.id, employeeId: row.employeeId, employeeName: row.employee?.name ?? row.employeeId,
      startDate: row.startDate.slice(0, 10), endDate: row.endDate.slice(0, 10), status: 'APPROVED' as const,
      notes: row.notes, thirteenthAdvanceRequested: row.thirteenthAdvanceRequested,
      thirteenthAdvanceStatus: row.thirteenthAdvanceStatus, sellTenDaysRequested: row.sellTenDaysRequested,
      sellTenDaysStatus: row.sellTenDaysStatus, source: 'vacation' as const, vacation: row,
    }));
    const pending = this.pendingRows().map((row) => ({
      id: row.id, employeeId: row.employeeId, employeeName: row.employee?.name ?? row.employeeId,
      startDate: row.date, endDate: row.endDate ?? row.date, status: 'PENDING' as const,
      notes: row.notes, thirteenthAdvanceRequested: !!row.thirteenthAdvanceRequested,
      thirteenthAdvanceStatus: row.thirteenthAdvanceStatus, sellTenDaysRequested: !!row.sellTenDaysRequested,
      sellTenDaysStatus: row.sellTenDaysStatus, source: 'portal-request' as const,
    }));
    return [...approved, ...pending].filter((row) => !employeeId || row.employeeId === employeeId);
  });
  readonly viewMode = signal<'month' | 'year'>('month');
  readonly viewYear = signal(new Date().getFullYear());
  readonly viewMonth = signal(new Date().getMonth() + 1);
  readonly detailItem = signal<VacationCalendarItem | null>(null);
  readonly annualMonthPopup = signal<number | null>(null);
  readonly decisionLoading = signal(false);
  readonly monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  readonly weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  readonly loading = signal(false);
  readonly dialogVisible = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly isEditing = computed(() => !!this.editingId());
  readonly saving = signal(false);
  readonly deletingBatch = signal(false);

  selectedRows: Vacation[] = [];

  formEmployeeId = '';
  formDates: Date[] = [];
  formNotes = '';

  readonly dayOccupancy = signal<DayOccupancyMap>({});
  readonly occupancyLoading = signal(false);
  readonly calendarYear = signal(new Date().getFullYear());
  readonly calendarMonth = signal(new Date().getMonth() + 1);

  readonly formatDate = formatIsoDate;

  onFilterEmployeeChange(employeeId: string): void {
    this.filterEmployeeId.set(employeeId);
    this.selectedRows = [];
  }

  ngOnInit(): void {
    this.loadEmployees();
    this.load();
    this.loadPending();
  }

  load(): void {
    this.loading.set(true);
    this.service.list().subscribe({
      next: (data) => {
        // Férias PENDING (solicitadas no portal) aparecem no cartão dedicado.
        this.rows.set(data.filter((row) => row.status !== 'PENDING'));
        this.selectedRows = [];
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao carregar férias.' });
      },
    });
  }

  loadPending(): void {
    this.portalService.listPendingRequests().subscribe({
      next: (rows) => this.pendingRows.set(rows.filter((row) => row.type === 'FERIAS')),
      error: () => this.pendingRows.set([]),
    });
  }

  monthLabel(month = this.viewMonth()): string { return this.monthNames[month - 1] ?? ''; }

  changeMonth(delta: number): void {
    let year = this.viewYear(); let month = this.viewMonth() + delta;
    if (month === 0) { month = 12; year--; }
    if (month === 13) { month = 1; year++; }
    this.viewYear.set(year); this.viewMonth.set(month);
  }

  setView(mode: 'month' | 'year'): void { this.viewMode.set(mode); }

  monthDays(year = this.viewYear(), month = this.viewMonth()): Array<number | null> {
    const first = new Date(year, month - 1, 1).getDay();
    const count = new Date(year, month, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  }

  itemsForDay(day: number, year = this.viewYear(), month = this.viewMonth()): VacationCalendarItem[] {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return this.calendarItems().filter((item) => item.startDate <= date && item.endDate >= date);
  }

  itemsForMonth(month: number, year = this.viewYear()): VacationCalendarItem[] {
    const start = `${year}-${String(month).padStart(2, '0')}-01`;
    const end = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    return this.calendarItems().filter((item) => item.startDate <= end && item.endDate >= start);
  }

  hasPendingForDay(day: number | null, year: number, month: number): boolean {
    return !!day && this.itemsForDay(day, year, month).some((item) => item.status === 'PENDING');
  }

  openDetail(item: VacationCalendarItem): void { this.detailItem.set(item); }

  openAnnualMonth(month: number): void { this.annualMonthPopup.set(month); }

  vacationDays(item: VacationCalendarItem): number {
    const start = new Date(`${item.startDate}T12:00:00`);
    const end = new Date(`${item.endDate}T12:00:00`);
    return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  }

  detailStatus(item: VacationCalendarItem, requested: boolean, status?: string | null): string {
    if (!requested) return 'Não solicitado';
    return status === 'APPROVED' ? 'Aprovado' : status === 'REJECTED' ? 'Recusado' : 'Pendente';
  }

  approvePending(item: VacationCalendarItem): void { this.decidePending(item, 'approve'); }
  rejectPending(item: VacationCalendarItem): void {
    this.confirm.confirm({ message: `Recusar definitivamente as férias de ${item.employeeName}?`, header: 'Recusar férias', icon: 'pi pi-exclamation-triangle', acceptLabel: 'Recusar', rejectLabel: 'Cancelar', acceptButtonStyleClass: 'p-button-danger', accept: () => this.decidePending(item, 'reject') });
  }

  private decidePending(item: VacationCalendarItem, action: 'approve' | 'reject'): void {
    this.decisionLoading.set(true);
    const request = { employeeId: item.employeeId, year: Number(item.startDate.slice(0, 4)), month: Number(item.startDate.slice(5, 7)), date: item.startDate, type: 'FERIAS' as const };
    const call = action === 'approve' ? this.portalService.approveRequest(request) : this.portalService.rejectRequest(request);
    call.subscribe({ next: () => { this.decisionLoading.set(false); this.detailItem.set(null); this.load(); this.loadPending(); this.scheduleRefresh.notify(); this.messages.add({ severity: 'success', summary: action === 'approve' ? 'Aprovado' : 'Recusado', detail: action === 'approve' ? 'Férias aprovadas.' : 'Solicitação removida definitivamente.' }); }, error: (err) => { this.decisionLoading.set(false); this.messages.add({ severity: 'error', summary: 'Erro', detail: err.error?.error ?? 'Não foi possível processar a solicitação.' }); } });
  }

  loadEmployees(): void {
    this.employeeService.list().subscribe({
      next: (data) => this.employees.set(sortEmployeesBySeniority(data.filter((e) => e.active))),
    });
  }

  dialogTitle(): string {
    return this.isEditing() ? 'Editar férias' : 'Nova férias';
  }

  onDialogVisibleChange(visible: boolean): void {
    this.dialogVisible.set(visible);
    if (!visible) {
      this.resetForm();
    }
  }

  openNew(): void {
    this.resetForm();
    this.dialogVisible.set(true);
  }

  openEdit(row: Vacation): void {
    this.editingId.set(row.id);
    const start = new Date(`${row.startDate.slice(0, 10)}T12:00:00`);
    const end = new Date(`${row.endDate.slice(0, 10)}T12:00:00`);
    this.formEmployeeId = row.employeeId;
    this.formDates = eachDayInRange(start, end);
    this.formNotes = row.notes ?? '';
    this.calendarYear.set(start.getFullYear());
    this.calendarMonth.set(start.getMonth() + 1);
    this.dialogVisible.set(true);
    this.reloadOccupancy();
  }

  resetForm(): void {
    this.editingId.set(null);
    this.formEmployeeId = '';
    this.formDates = [];
    this.formNotes = '';
    this.dayOccupancy.set({});
    this.occupancyLoading.set(false);
    const now = new Date();
    this.calendarYear.set(now.getFullYear());
    this.calendarMonth.set(now.getMonth() + 1);
  }

  onEmployeeChange(): void {
    this.formDates = [];
    this.reloadOccupancy();
  }

  onCalendarPeriodChange(period: { year: number; month: number }): void {
    this.calendarYear.set(period.year);
    this.calendarMonth.set(period.month);
    this.formDates = [];
    this.reloadOccupancy();
  }

  private reloadOccupancy(): void {
    if (!this.formEmployeeId) {
      this.dayOccupancy.set({});
      this.occupancyLoading.set(false);
      return;
    }
    const employeeId = this.formEmployeeId;
    const year = this.calendarYear();
    const month = this.calendarMonth();
    this.occupancyLoading.set(true);
    this.occupancyService.loadForMonth(employeeId, year, month).subscribe({
      next: (map) => {
        if (this.formEmployeeId === employeeId) {
          this.dayOccupancy.set(map);
          this.occupancyLoading.set(false);
        }
      },
      error: () => {
        if (this.formEmployeeId === employeeId) {
          this.dayOccupancy.set({});
          this.occupancyLoading.set(false);
        }
      },
    });
  }

  periodsPreview(): string {
    return formatPeriodsSummaryPt(datesToContinuousPeriods(this.formDates));
  }

  canSave(): boolean {
    return !!this.formEmployeeId && this.formDates.length > 0;
  }

  save(): void {
    if (!this.formEmployeeId || this.formDates.length === 0) {
      this.messages.add({
        severity: 'warn',
        summary: 'Validação',
        detail: 'Selecione funcionário e ao menos uma data.',
      });
      return;
    }

    const periods = datesToContinuousPeriods(this.formDates);
    const notes = this.formNotes.trim() || undefined;
    this.saving.set(true);

    if (this.isEditing()) {
      if (periods.length !== 1) {
        this.saving.set(false);
        this.messages.add({
          severity: 'warn',
          summary: 'Validação',
          detail: 'Edição permite apenas um período contínuo.',
        });
        return;
      }
      const updatePayload: UpdateVacationPayload = {
        employeeId: this.formEmployeeId,
        startDate: periods[0].startDate,
        endDate: periods[0].endDate,
        notes: notes ?? null,
      };
      this.service.update(this.editingId()!, updatePayload).subscribe({
        next: () => {
          this.saving.set(false);
          this.dialogVisible.set(false);
          this.messages.add({ severity: 'success', summary: 'Atualizado', detail: 'Férias atualizadas.' });
          this.load();
          this.scheduleRefresh.notify();
        },
        error: (err) => {
          this.saving.set(false);
          this.messages.add({
            severity: 'error',
            summary: 'Erro',
            detail: err.error?.error ?? 'Falha ao atualizar férias.',
          });
        },
      });
      return;
    }

    this.service.createBatch({ employeeId: this.formEmployeeId, periods, notes }).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.dialogVisible.set(false);
        this.messages.add({
          severity: batchResultSeverity(res),
          summary: res.created > 0 ? 'Criado' : 'Atenção',
          detail: batchResultDetail(res, 'período de férias'),
        });
        if (res.created > 0) {
          this.load();
          this.scheduleRefresh.notify();
        }
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({
          severity: 'error',
          summary: 'Erro',
          detail: err.error?.error ?? 'Falha ao criar férias.',
        });
      },
    });
  }

  confirmDelete(row: Vacation): void {
    this.confirm.confirm({
      message: `Excluir férias de ${row.employee?.name ?? row.employeeId}?`,
      header: 'Confirmar exclusão',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.delete(row.id),
    });
  }

  confirmDeleteSelected(): void {
    if (this.selectedRows.length === 0) return;
    this.confirm.confirm({
      message: `Excluir ${this.selectedRows.length} registro(s) selecionado(s)?`,
      header: 'Confirmar exclusão em lote',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.deleteSelected(),
    });
  }

  private delete(id: string): void {
    this.service.delete(id).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: 'Excluído', detail: 'Férias removidas.' });
        this.load();
        this.scheduleRefresh.notify();
      },
      error: () => {
        this.messages.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao excluir.' });
      },
    });
  }

  private deleteSelected(): void {
    const ids = this.selectedRows.map((r) => r.id);
    this.deletingBatch.set(true);
    this.service.deleteBatch(ids).subscribe({
      next: (res) => {
        this.deletingBatch.set(false);
        this.messages.add({
          severity: res.failed.length > 0 ? 'warn' : 'success',
          summary: res.failed.length > 0 ? 'Parcial' : 'Excluído',
          detail: batchDeleteDetail(res, 'férias'),
        });
        if (res.deleted > 0) {
          this.load();
          this.scheduleRefresh.notify();
        }
      },
      error: () => {
        this.deletingBatch.set(false);
        this.messages.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao excluir selecionados.' });
      },
    });
  }
}
