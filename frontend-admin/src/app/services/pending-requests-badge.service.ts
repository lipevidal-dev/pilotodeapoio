import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import type { PendingPortalRequest, PortalRequestType } from '../models/api.models';

/** Rota do menu admin que concentra cada tipo de solicitação do portal. */
const TYPE_TO_ROUTE: Record<PortalRequestType, string> = {
  FP: '/cadastros/folgas-pedidas',
  FOLGA: '/cadastros/folgas-pedidas',
  FS: '/cadastros/folgas-pedidas',
  FA: '/cadastros/folgas-pedidas',
  FANI: '/cadastros/folgas-pedidas',
  ND: '/cadastros/folgas-pedidas',
  VOO: '/cadastros/voos',
  FERIAS: '/cadastros/ferias',
  SIMULADOR: '/cadastros/simulador',
  CURSO: '/cadastros/curso',
  CMA: '/cadastros/cma',
  OUTRO: '/cadastros/outros',
  REUNIAO_ASSUNTOS: '/cadastros/outros',
  TURNO: '/cadastros/outros',
};

const REFRESH_INTERVAL_MS = 60_000;

/**
 * Contador de solicitações pendentes do portal para exibir badges no menu
 * do admin (folga → Folgas Pedidas, voo → Voos, etc.).
 */
@Injectable({ providedIn: 'root' })
export class PendingRequestsBadgeService {
  // HttpClient direto (não PortalService) para evitar dependência circular:
  // o PortalService dispara refresh() deste serviço após aprovar/rejeitar.
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  private readonly countsByRoute = signal<Map<string, number>>(new Map());

  readonly totalPending = computed(() => {
    let total = 0;
    for (const count of this.countsByRoute().values()) total += count;
    return total;
  });

  countForRoute(route: string): number {
    return this.countsByRoute().get(route) ?? 0;
  }

  /** Inicia o polling (chamado uma vez pelo layout admin). */
  start(): void {
    if (this.intervalId !== null) return;
    this.refresh();
    this.intervalId = setInterval(() => this.refresh(), REFRESH_INTERVAL_MS);
  }

  stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /** Recarrega as contagens — também chamado após aprovar/rejeitar/navegar. */
  refresh(): void {
    this.http
      .get<PendingPortalRequest[]>(`${this.base}/portal/requests/pending`)
      .pipe(catchError(() => of([] as PendingPortalRequest[])))
      .subscribe({
        next: (portal) => {
          const counts = new Map<string, number>();
          for (const row of portal) {
            const route = TYPE_TO_ROUTE[row.type];
            if (!route) continue;
            counts.set(route, (counts.get(route) ?? 0) + 1);
          }
          this.countsByRoute.set(counts);
        },
      });
  }
}
