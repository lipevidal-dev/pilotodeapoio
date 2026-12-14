import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { PortalService } from '../../services/portal.service';
import { ViewportService } from '../../core/viewport.service';
import type {
  PortalMonthShiftPreference,
  PortalShiftOption,
  PortalShiftPreferencesResponse,
} from '../../models/api.models';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

@Component({
  selector: 'app-portal-shift-preferences',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    ButtonModule,
    InputNumberModule,
    MessageModule,
    ToastModule,
  ],
  providers: [MessageService],
  templateUrl: './portal-shift-preferences.component.html',
  styleUrl: './portal-shift-preferences.component.scss',
})
export class PortalShiftPreferencesComponent implements OnInit {
  private readonly portalService = inject(PortalService);
  private readonly messages = inject(MessageService);
  private readonly viewport = inject(ViewportService);

  readonly isMobile = this.viewport.isMobile;

  readonly yearSig = signal(new Date().getFullYear());
  readonly loading = signal(false);
  readonly savingMonth = signal<number | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly data = signal<PortalShiftPreferencesResponse | null>(null);

  readonly monthNames = MONTH_NAMES;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.portalService.getShiftPreferences(this.yearSig()).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.data.set(response);
      },
      error: (err: { error?: { error?: string } }) => {
        this.loading.set(false);
        this.data.set(null);
        this.loadError.set(err.error?.error ?? 'Não foi possível carregar suas preferências.');
      },
    });
  }

  prevYear(): void {
    this.yearSig.update((y) => y - 1);
    this.load();
  }

  nextYear(): void {
    this.yearSig.update((y) => y + 1);
    this.load();
  }

  goCurrentYear(): void {
    this.yearSig.set(new Date().getFullYear());
    this.load();
  }

  monthLabel(month: number): string {
    return MONTH_NAMES[month - 1] ?? String(month);
  }

  isMonthSaving(month: number): boolean {
    return this.savingMonth() === month;
  }

  isShiftSelected(monthRow: PortalMonthShiftPreference, shift: PortalShiftOption): boolean {
    return monthRow.shiftId === shift.id;
  }

  /** Seleciona um turno por mês; clicar de novo no mesmo turno remove a preferência. */
  onShiftClick(month: number, shift: PortalShiftOption): void {
    if (this.isMonthSaving(month)) return;

    const current = this.data()?.months.find((row) => row.month === month);
    const clearing = current?.shiftId === shift.id;
    const nextShiftId = clearing ? null : shift.id;

    this.savingMonth.set(month);
    this.portalService
      .setShiftPreference({
        year: this.yearSig(),
        month,
        shiftId: nextShiftId,
      })
      .subscribe({
        next: () => {
          this.savingMonth.set(null);
          this.data.update((state) => {
            if (!state) return state;
            return {
              ...state,
              months: state.months.map((row) =>
                row.month === month
                  ? {
                      ...row,
                      shiftId: nextShiftId,
                      shiftCode: clearing ? null : shift.code,
                      shiftName: clearing ? null : shift.name,
                    }
                  : row,
              ),
            };
          });
          this.messages.add({
            severity: 'success',
            summary: this.monthLabel(month),
            detail: clearing
              ? 'Preferência removida para este mês.'
              : `Preferência salva: ${shift.code}.`,
            life: 2500,
          });
        },
        error: (err: { error?: { error?: string } }) => {
          this.savingMonth.set(null);
          this.messages.add({
            severity: 'error',
            summary: 'Erro',
            detail: err.error?.error ?? 'Não foi possível salvar a preferência.',
          });
        },
      });
  }
}
