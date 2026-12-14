import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { ChartModule } from 'primeng/chart';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { forkJoin } from 'rxjs';
import { ScheduleService } from '../../services/schedule.service';
import { EmployeeService } from '../../services/employee.service';
import type { EmployeeMonthlyShiftPreferenceRow, ScheduleMonthResponse } from '../../models/api.models';
import {
  buildDashboardAnalytics,
  type DashboardAnalytics,
  type DashboardCategoryFilter,
  type DashboardFilters,
  type DashboardRoleFilter,
} from '../../utils/dashboard-analytics.util';

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ButtonModule,
    SelectModule,
    ChartModule,
    MessageModule,
    ProgressSpinnerModule,
    TagModule,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly scheduleService = inject(ScheduleService);
  private readonly employeeService = inject(EmployeeService);

  readonly yearSig = signal(new Date().getFullYear());
  readonly monthSig = signal(new Date().getMonth() + 1);
  readonly employeeIdSig = signal<string | null>(null);
  readonly roleSig = signal<DashboardRoleFilter>('ALL');
  readonly categorySig = signal<DashboardCategoryFilter>('ALL');

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly scheduleData = signal<ScheduleMonthResponse | null>(null);
  readonly portalPrefs = signal<EmployeeMonthlyShiftPreferenceRow[]>([]);
  readonly analytics = signal<DashboardAnalytics | null>(null);

  readonly roleOptions = [
    { label: 'Todos os cargos', value: 'ALL' as const },
    { label: 'PAO', value: 'PAO' as const },
    { label: 'APAO', value: 'APAO' as const },
  ];

  readonly categoryOptions = [
    { label: 'Tudo', value: 'ALL' as const },
    { label: 'Só turnos rateio', value: 'SHIFTS' as const },
    { label: 'Folgas e férias', value: 'OFF' as const },
    { label: 'Outros tipos', value: 'OTHER' as const },
  ];

  readonly periodLabel = computed(() => {
    const m = this.monthSig();
    return `${MONTH_LABELS[m - 1]}/${this.yearSig()}`;
  });

  readonly employeeOptions = computed(() => {
    const emps = this.scheduleData()?.employees ?? [];
    return [
      { label: 'Todos os colaboradores', value: null as string | null },
      ...emps
        .filter((e) => e.active)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
        .map((e) => ({ label: e.name, value: e.id })),
    ];
  });

  readonly scheduleStatus = computed(() => this.scheduleData()?.scheduleMonth.status ?? null);

  ngOnInit(): void {
    this.loadDashboard();
  }

  prevMonth(): void {
    const m = this.monthSig();
    const y = this.yearSig();
    if (m === 1) {
      this.monthSig.set(12);
      this.yearSig.set(y - 1);
    } else {
      this.monthSig.set(m - 1);
    }
    this.loadDashboard();
  }

  nextMonth(): void {
    const m = this.monthSig();
    const y = this.yearSig();
    if (m === 12) {
      this.monthSig.set(1);
      this.yearSig.set(y + 1);
    } else {
      this.monthSig.set(m + 1);
    }
    this.loadDashboard();
  }

  goToday(): void {
    const now = new Date();
    this.yearSig.set(now.getFullYear());
    this.monthSig.set(now.getMonth() + 1);
    this.loadDashboard();
  }

  onFiltersChange(): void {
    this.recomputeAnalytics();
  }

  applySearch(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.error.set(null);
    const year = this.yearSig();
    const month = this.monthSig();

    forkJoin({
      schedule: this.scheduleService.getSchedule(year, month),
      prefs: this.employeeService.listMonthlyShiftPreferences(year, month),
    }).subscribe({
      next: ({ schedule, prefs }) => {
        this.scheduleData.set(schedule);
        this.portalPrefs.set(prefs.preferences);
        this.recomputeAnalytics(schedule);
        this.loading.set(false);
      },
      error: () => {
        this.scheduleData.set(null);
        this.analytics.set(null);
        this.error.set(`Não foi possível carregar dados para ${this.periodLabel()}.`);
        this.loading.set(false);
      },
    });
  }

  private recomputeAnalytics(data = this.scheduleData()): void {
    if (!data) {
      this.analytics.set(null);
      return;
    }
    const filters: DashboardFilters = {
      year: this.yearSig(),
      month: this.monthSig(),
      employeeId: this.employeeIdSig(),
      role: this.roleSig(),
      category: this.categorySig(),
    };
    this.analytics.set(buildDashboardAnalytics(data, this.portalPrefs(), filters));
  }

  statusSeverity(status: string | null): 'success' | 'info' | 'warn' | 'secondary' {
    switch (status) {
      case 'PUBLISHED':
        return 'success';
      case 'GENERATED':
        return 'info';
      default:
        return 'secondary';
    }
  }
}
