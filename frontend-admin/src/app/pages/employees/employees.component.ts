import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { CommonModule } from '@angular/common';

import { FormsModule } from '@angular/forms';

import { TableModule } from 'primeng/table';

import { CardModule } from 'primeng/card';

import { ButtonModule } from 'primeng/button';

import { TagModule } from 'primeng/tag';

import { DialogModule } from 'primeng/dialog';

import { InputTextModule } from 'primeng/inputtext';

import { InputNumberModule } from 'primeng/inputnumber';

import { SelectModule } from 'primeng/select';

import { MultiSelectModule } from 'primeng/multiselect';

import { SelectButtonModule } from 'primeng/selectbutton';

import { CheckboxModule } from 'primeng/checkbox';

import { DatePickerModule } from 'primeng/datepicker';

import { MessageModule } from 'primeng/message';

import { ConfirmationService, MessageService } from 'primeng/api';

import { EmployeeService } from '../../services/employee.service';

import { RoleService } from '../../services/role.service';

import { ShiftService } from '../../services/shift.service';

import { OperationalCalendarComponent } from '../../components/operational-calendar/operational-calendar.component';

import { buildMonthGrid } from '../../components/operational-calendar/operational-calendar.utils';

import { dateToIso, formatIsoDate } from '../../utils/date-format';
import { validateInstructionPeriodInput } from '../../utils/instruction-period.util';

import { mergeDates } from '../../utils/date-range-utils';

import { formatSeniorityLabel, sortEmployeesBySeniority } from '../../utils/employee-sort.util';

import type { CreateEmployeePayload, Employee, JobRole, Shift } from '../../models/api.models';
import { shiftMatchesEmployeeType } from '../../utils/build-manual-allocation-options.util';
import {
  isRateioShiftCode,
  preferenceShiftCodesForCargo,
  RATEIO_SHIFT_ORDER,
  type RateioShiftCode,
} from '../../utils/shift-code.util';



type EmployeeFilter = 'all' | 'active' | 'inactive' | string;

type DialogMode = 'create' | 'edit';



@Component({

  selector: 'app-employees',

  standalone: true,

  imports: [

    CommonModule,

    FormsModule,

    TableModule,

    CardModule,

    ButtonModule,

    TagModule,

    DialogModule,

    InputTextModule,

    InputNumberModule,

    SelectModule,

    MultiSelectModule,

    SelectButtonModule,

    CheckboxModule,

    DatePickerModule,

    MessageModule,

    OperationalCalendarComponent,

  ],

  templateUrl: './employees.component.html',

  styleUrl: './employees.component.scss',

})

export class EmployeesComponent implements OnInit {

  private readonly employeeService = inject(EmployeeService);

  private readonly roleService = inject(RoleService);

  private readonly shiftService = inject(ShiftService);

  private readonly messages = inject(MessageService);

  private readonly confirm = inject(ConfirmationService);



  readonly employees = signal<Employee[]>([]);

  readonly roles = signal<JobRole[]>([]);

  readonly shifts = signal<Shift[]>([]);

  readonly loading = signal(false);

  readonly dialogVisible = signal(false);

  readonly saving = signal(false);

  readonly loadingDetail = signal(false);



  dialogMode: DialogMode = 'create';

  editingId = '';

  formName = '';

  formRoleId = '';

  formBirthDate: Date | null = null;

  formSeniorityNumber: number | null = null;

  formActive = true;
  formInactiveAt: Date | null = null;

  formNoFlightDates: Date[] = [];

  formRestrictedShiftIds: string[] = [];

  /** Preferência principal (T6/T7/T8/T9) — persiste em preferredShiftIds. */
  formPrimaryPreferredShiftId: string | null = null;

  formIsFcf = false;

  formInstructionStartDate: Date | null = null;

  formInstructionEndDate: Date | null = null;

  formManualScheduleOnly = false;

  formIsCmte = false;

  formPortalLogin = '';

  formPortalPassword = '';

  private pendingDeactivationEmployeeId: string | null = null;

  readonly weekdayOptions = [
    { label: 'Domingo', value: 0 },
    { label: 'Segunda', value: 1 },
    { label: 'Terça', value: 2 },
    { label: 'Quarta', value: 3 },
    { label: 'Quinta', value: 4 },
    { label: 'Sexta', value: 5 },
    { label: 'Sábado', value: 6 },
  ];

  calendarViewYear = new Date().getFullYear();

  calendarViewMonth = new Date().getMonth() + 1;

  // A operação diária trabalha, por padrão, apenas com quem está na equipe ativa.
  filter = signal<EmployeeFilter>('active');



  readonly filterOptions = computed(() => {

    const base = [

      { label: 'Todos', value: 'all' as const },

      { label: 'Ativos', value: 'active' as const },

      { label: 'Inativos', value: 'inactive' as const },

    ];

    const cargoFilters = this.roles().map((r) => ({ label: r.code, value: r.code }));

    return [...base, ...cargoFilters];

  });



  readonly cargoOptions = computed(() =>

    this.roles()

      .filter((r) => r.active)

      .map((r) => ({

        label: `${r.code} — ${r.name}`,

        value: r.id,

      })),

  );



  readonly shiftOptions = computed(() =>

    this.shifts()

      .filter((s) => s.active)

      .map((s) => ({

        label: `${s.code} — ${s.name}`,

        value: s.id,

        code: s.code.toUpperCase(),

      })),

  );



  readonly rateioShiftOptions = computed(() =>
    this.shiftOptions()
      .filter(
        (s): s is { label: string; value: string; code: RateioShiftCode } =>
          isRateioShiftCode(s.code),
      )
      .sort((a, b) => (RATEIO_SHIFT_ORDER.get(a.code) ?? 99) - (RATEIO_SHIFT_ORDER.get(b.code) ?? 99)),
  );



  readonly shiftsForSelectedCargo = computed(() =>
    this.shifts()
      .filter((s) => s.active && shiftMatchesEmployeeType(s, this.selectedRoleCode()))
      .sort((a, b) => a.displayOrder - b.displayOrder || a.code.localeCompare(b.code)),
  );

  readonly primaryShiftOptions = computed(() => {
    const allowedCodes = new Set(preferenceShiftCodesForCargo(this.selectedRoleCode()));
    const opts = this.shiftsForSelectedCargo()
      .filter((s) => allowedCodes.has(s.code.toUpperCase()))
      .map((s) => ({
        label: `${s.code.toUpperCase()} — ${s.name}`,
        value: s.id,
      }));
    return [{ label: 'Nenhum', value: null as string | null }, ...opts];
  });



  readonly filteredEmployees = computed(() => {

    const rows = this.employees();

    let filtered: Employee[];

    switch (this.filter()) {

      case 'active':

        filtered = rows.filter((e) => e.active);

        break;

      case 'inactive':

        filtered = rows.filter((e) => !e.active);

        break;

      case 'all':

        filtered = rows;

        break;

      default:

        filtered = rows.filter((e) => e.cargoCode === this.filter());

    }

    return sortEmployeesBySeniority(filtered);

  });



  readonly formatDate = formatIsoDate;



  ngOnInit(): void {

    this.loadRoles();

    this.loadShifts();

    this.load();

  }



  loadRoles(): void {

    this.roleService.list(true).subscribe({

      next: (rows) => this.roles.set(rows),

      error: () => {

        this.messages.add({

          severity: 'warn',

          summary: 'Cargos',

          detail: 'Não foi possível carregar cargos ativos.',

        });

      },

    });

  }



  loadShifts(): void {

    this.shiftService.list(true).subscribe({

      next: (rows) => this.shifts.set(rows),

      error: () => {

        this.messages.add({

          severity: 'warn',

          summary: 'Turnos',

          detail: 'Não foi possível carregar turnos.',

        });

      },

    });

  }



  load(): void {

    this.loading.set(true);

    this.employeeService.list().subscribe({

      next: (rows) => {

        this.employees.set(sortEmployeesBySeniority(rows));

        this.loading.set(false);

      },

      error: () => {

        this.loading.set(false);

        this.messages.add({

          severity: 'error',

          summary: 'Erro',

          detail: 'Não foi possível carregar funcionários.',

        });

      },

    });

  }



  dialogTitle(): string {

    return this.dialogMode === 'create' ? 'Novo funcionário' : 'Editar funcionário';

  }



  openNew(): void {

    this.pendingDeactivationEmployeeId = null;

    this.dialogMode = 'create';

    this.editingId = '';

    this.formName = '';

    this.formRoleId = this.cargoOptions()[0]?.value ?? '';

    this.formBirthDate = null;

    this.formSeniorityNumber = null;

    this.formActive = true;
    this.formInactiveAt = null;

    this.formNoFlightDates = [];

    this.formRestrictedShiftIds = [];

    this.formPrimaryPreferredShiftId = null;

    this.formIsFcf = false;

    this.formInstructionStartDate = null;
    this.formInstructionEndDate = null;
    this.formManualScheduleOnly = false;
    this.formIsCmte = false;

    this.formPortalLogin = '';

    this.formPortalPassword = '';

    this.dialogVisible.set(true);

  }



  openEdit(emp: Employee): void {

    this.dialogMode = 'edit';

    this.editingId = emp.id;

    this.formName = emp.name;

    this.formRoleId = emp.roleId ?? '';

    this.formBirthDate = emp.birthDate ? new Date(`${emp.birthDate}T12:00:00`) : null;

    this.formSeniorityNumber = emp.seniorityNumber ?? null;

    this.formActive = emp.active;
    this.formInactiveAt = emp.inactiveAt ? new Date(`${emp.inactiveAt}T12:00:00`) : null;

    this.formNoFlightDates = [];

    this.formRestrictedShiftIds = [];

    this.formPrimaryPreferredShiftId = null;

    this.formIsFcf = false;

    this.formInstructionStartDate = null;
    this.formInstructionEndDate = null;
    this.formManualScheduleOnly = false;
    this.formIsCmte = false;

    this.formPortalLogin = '';

    this.formPortalPassword = '';

    this.dialogVisible.set(true);

    this.loadingDetail.set(true);

    this.employeeService.get(emp.id).subscribe({

      next: (detail) => {

        this.formNoFlightDates = (detail.noFlightDates ?? []).map((d) => new Date(`${d}T12:00:00`));

        this.formRestrictedShiftIds = [...(detail.restrictedShiftIds ?? [])];

        this.formPrimaryPreferredShiftId = this.resolvePrimaryPreferredShiftId(

          detail.preferredShiftIds ?? [],

          detail.preferredShifts ?? [],

        );

        this.formIsFcf = detail.isFcf ?? false;
        this.formActive = detail.active;
        this.formInactiveAt = detail.inactiveAt ? new Date(`${detail.inactiveAt}T12:00:00`) : null;
        if (this.pendingDeactivationEmployeeId === detail.id) {
          this.formActive = false;
          this.formInactiveAt = null;
          this.pendingDeactivationEmployeeId = null;
        }

        this.formInstructionStartDate = detail.instructionStartDate
          ? new Date(`${detail.instructionStartDate}T12:00:00`)
          : null;
        this.formInstructionEndDate = detail.instructionEndDate
          ? new Date(`${detail.instructionEndDate}T12:00:00`)
          : null;

        this.formManualScheduleOnly = detail.manualScheduleOnly ?? false;
        this.formIsCmte = detail.isCmte ?? false;

        this.formPortalLogin = detail.portalLogin ?? '';

        this.formPortalPassword = '';

        this.loadingDetail.set(false);

      },

      error: () => {

        this.loadingDetail.set(false);

        this.messages.add({

          severity: 'warn',

          summary: 'Restrições',

          detail: 'Não foi possível carregar restrições do funcionário.',

        });

      },

    });

  }



  onCalendarPeriodChange(period: { year: number; month: number }): void {

    this.calendarViewYear = period.year;

    this.calendarViewMonth = period.month;

  }



  selectFullMonthForNoFlight(): void {

    const days = buildMonthGrid(this.calendarViewYear, this.calendarViewMonth)

      .filter((c) => c.inMonth)

      .map((c) => c.date);

    this.formNoFlightDates = mergeDates(this.formNoFlightDates, days);

  }



  noFlightSummary(): string {

    const n = this.formNoFlightDates.length;

    return n === 0 ? 'Nenhum dia bloqueado para voo' : `${n} dia(s) bloqueado(s) para voo`;

  }



  allShiftsRestricted(): boolean {

    const opts = this.rateioShiftOptions();

    if (opts.length === 0) return false;

    return opts.every((o) => this.formRestrictedShiftIds.includes(o.value));

  }



  restrictedPreferredConflict(): boolean {

    if (!this.formPrimaryPreferredShiftId) return false;

    return this.formRestrictedShiftIds.includes(this.formPrimaryPreferredShiftId);

  }



  isShiftAvoided(shiftId: string): boolean {

    return this.formRestrictedShiftIds.includes(shiftId);

  }



  setShiftAvoided(shiftId: string, avoided: boolean): void {

    if (avoided) {

      if (!this.formRestrictedShiftIds.includes(shiftId)) {

        this.formRestrictedShiftIds = [...this.formRestrictedShiftIds, shiftId];

      }

      if (this.formPrimaryPreferredShiftId === shiftId) {

        this.formPrimaryPreferredShiftId = null;

      }

      return;

    }

    this.formRestrictedShiftIds = this.formRestrictedShiftIds.filter((id) => id !== shiftId);

  }



  resolvePrimaryPreferredShiftId(
    preferredShiftIds: string[],
    preferredShifts: Array<{ id: string; code: string }>,
  ): string | null {
    const allowedIds = new Set(
      this.primaryShiftOptions()
        .map((o) => o.value)
        .filter((v): v is string => v != null),
    );

    for (const id of preferredShiftIds) {
      if (allowedIds.has(id)) return id;
    }

    for (const pref of preferredShifts) {
      const code = pref.code.toUpperCase();
      const match = this.shiftsForSelectedCargo().find((s) => s.code.toUpperCase() === code);
      if (match && allowedIds.has(match.id)) return match.id;
    }

    return null;
  }

  onRoleChange(): void {
    const allowed = new Set(
      this.primaryShiftOptions()
        .map((o) => o.value)
        .filter((v): v is string => v != null),
    );
    if (this.formPrimaryPreferredShiftId && !allowed.has(this.formPrimaryPreferredShiftId)) {
      this.formPrimaryPreferredShiftId = null;
    }
    this.formRestrictedShiftIds = this.formRestrictedShiftIds.filter((id) => allowed.has(id));
  }

  showShiftPreferenceSection(): boolean {
    const cargo = this.selectedRoleCode();
    return cargo === 'PAO' || cargo === 'APAO';
  }

  shiftPreferenceHint(): string {
    return this.selectedRoleCode() === 'APAO'
      ? 'Turnos T1–T4 disponíveis para APAO. O portal colaborador pode definir preferência por mês; este cadastro é o fallback permanente para o motor.'
      : 'Turno principal de rateio (T6, T7 ou T8). Usado pelo motor quando não houver preferência mensal no portal.';
  }

  selectedRoleCode(): string {
    return this.roles().find((r) => r.id === this.formRoleId)?.code ?? 'PAO';
  }

  seniorityHint(): string {
    return this.selectedRoleCode() === 'APAO'
      ? 'Opcional. Ex.: 2 será exibido como 2A'
      : 'Opcional. Se vazio, recebe o próximo número do grupo PAO';
  }

  portalPasswordHint(): string {
    if (this.dialogMode === 'create') {
      return 'Obrigatória se informar login. Mínimo 6 caracteres.';
    }
    return 'Deixe em branco para manter a senha atual. Mínimo 6 caracteres se alterar.';
  }

  private portalAccessPayload(): { portalLogin?: string | null; portalPassword?: string | null } {
    const login = this.formPortalLogin.trim().toLowerCase();
    const password = this.formPortalPassword.trim();

    if (this.dialogMode === 'edit') {
      return {
        portalLogin: login || null,
        portalPassword: password || null,
      };
    }

    if (!login) return {};

    return {
      portalLogin: login,
      portalPassword: password || null,
    };
  }

  private validatePortalAccess(): string | null {
    const login = this.formPortalLogin.trim();
    const password = this.formPortalPassword.trim();
    if (login.length > 0 && login.length < 3) {
      return 'Login deve ter ao menos 3 caracteres.';
    }
    if (this.dialogMode === 'create' && login && !password) {
      return 'Informe a senha para criar o acesso ao portal colaborador.';
    }
    if (password && password.length < 6) {
      return 'Senha deve ter ao menos 6 caracteres.';
    }
    return null;
  }



  displaySeniority(emp: Employee): string {

    return emp.seniorityLabel || formatSeniorityLabel(emp);

  }



  formatBirthday(value: string | null | undefined): string {

    return value ? formatIsoDate(value) : '—';

  }



  save(): void {

    const name = this.formName.trim();

    if (!name) {

      this.messages.add({ severity: 'warn', summary: 'Validação', detail: 'Informe o nome.' });

      return;

    }

    if (!this.formRoleId) {

      this.messages.add({ severity: 'warn', summary: 'Validação', detail: 'Selecione o cargo.' });

      return;

    }

    const portalError = this.validatePortalAccess();
    if (portalError) {
      this.messages.add({ severity: 'warn', summary: 'Validação', detail: portalError });
      return;
    }

    const instructionError = validateInstructionPeriodInput(
      this.formInstructionStartDate,
      this.formInstructionEndDate,
    );
    if (instructionError) {
      this.messages.add({ severity: 'warn', summary: 'Validação', detail: instructionError });
      return;
    }

    const isFcf = this.formIsFcf;

    const instructionStartDate = this.formInstructionStartDate
      ? dateToIso(this.formInstructionStartDate)
      : null;
    const instructionEndDate = this.formInstructionEndDate
      ? dateToIso(this.formInstructionEndDate)
      : null;

    this.saving.set(true);

    const birthDate = this.formBirthDate ? dateToIso(this.formBirthDate) : null;
    const inactiveAt = !this.formActive && this.formInactiveAt ? dateToIso(this.formInactiveAt) : null;

    const noFlightDates = [...new Set(this.formNoFlightDates.map((d) => dateToIso(d)))].sort();

    const preferredShiftIds = this.formPrimaryPreferredShiftId ? [this.formPrimaryPreferredShiftId] : [];

    if (this.dialogMode === 'create') {

      const payload: CreateEmployeePayload = {

        name,

        roleId: this.formRoleId,

        birthDate,

        seniorityNumber: this.formSeniorityNumber ?? undefined,

        active: this.formActive,
        inactiveAt,

        noFlightDates,

        restrictedShiftIds: this.formRestrictedShiftIds,

        preferredShiftIds,

        isFcf,

        instructionStartDate,

        instructionEndDate,

        manualScheduleOnly: this.formManualScheduleOnly,

        isCmte: this.formIsCmte,

        ...this.portalAccessPayload(),

      };

      this.employeeService.create(payload).subscribe({

        next: () => this.onSaveSuccess('Funcionário cadastrado.'),

        error: (err) => this.onSaveError(err.error?.error ?? 'Falha ao criar funcionário.'),

      });

      return;

    }



    this.employeeService

      .update(this.editingId, {

        name,

        roleId: this.formRoleId,

        birthDate,

        seniorityNumber: this.formSeniorityNumber,

        active: this.formActive,
        inactiveAt,

        noFlightDates,

        restrictedShiftIds: this.formRestrictedShiftIds,

        preferredShiftIds,

        isFcf,

        instructionStartDate,

        instructionEndDate,

        manualScheduleOnly: this.formManualScheduleOnly,

        isCmte: this.formIsCmte,

        ...this.portalAccessPayload(),

      })

      .subscribe({

        next: () => this.onSaveSuccess('Funcionário atualizado.'),

        error: (err) => this.onSaveError(err.error?.error ?? 'Falha ao atualizar funcionário.'),

      });

  }



  private onSaveSuccess(detail: string): void {

    this.saving.set(false);

    this.dialogVisible.set(false);

    this.messages.add({ severity: 'success', summary: 'Salvo', detail });

    this.load();

  }



  private onSaveError(detail: string): void {

    this.saving.set(false);

    this.messages.add({ severity: 'error', summary: 'Erro', detail });

  }



  toggleActive(emp: Employee): void {

    // Ao inativar, abra o cadastro para que o usuário informe a data
    // em que o funcionário deve deixar de aparecer na escala.
    if (emp.active) {
      this.pendingDeactivationEmployeeId = emp.id;
      this.openEdit(emp);
      return;
    }

    const next = !emp.active;

    this.employeeService.update(emp.id, { active: next }).subscribe({

      next: () => {

        this.messages.add({

          severity: 'success',

          summary: next ? 'Ativado' : 'Inativado',

          detail: `${emp.name} agora está ${next ? 'ativo' : 'inativo'}.`,

        });

        this.load();

      },

      error: () => {

        this.messages.add({ severity: 'error', summary: 'Erro', detail: 'Falha ao alterar status.' });

      },

    });

  }

  onDialogVisibleChange(visible: boolean): void {
    this.dialogVisible.set(visible);
    if (!visible) {
      this.pendingDeactivationEmployeeId = null;
    }
  }



  confirmDelete(emp: Employee): void {

    this.confirm.confirm({

      message: `Tem certeza que deseja excluir ${emp.name}?`,

      header: 'Confirmar exclusão',

      icon: 'pi pi-exclamation-triangle',

      acceptLabel: 'Excluir',

      rejectLabel: 'Cancelar',

      acceptButtonStyleClass: 'p-button-danger',

      accept: () => this.delete(emp),

    });

  }



  private delete(emp: Employee): void {

    this.employeeService.delete(emp.id).subscribe({

      next: () => {

        this.messages.add({ severity: 'success', summary: 'Excluído', detail: 'Funcionário removido.' });

        this.load();

      },

      error: (err) => {

        const body = err.error;

        if (body?.code === 'HAS_OPERATIONAL_HISTORY') {

          this.messages.add({

            severity: 'warn',

            summary: 'Exclusão não permitida',

            detail: body.error ?? 'Funcionário possui histórico. Inative em vez de excluir.',

            life: 8000,

          });

          return;

        }

        this.messages.add({ severity: 'error', summary: 'Erro', detail: body?.error ?? 'Falha ao excluir.' });

      },

    });

  }



  cargoSeverity(code: string): 'warn' | 'info' | 'success' | 'secondary' {

    if (code === 'PAO') return 'warn';

    if (code === 'APAO') return 'info';

    return 'secondary';

  }

}

