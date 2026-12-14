import type { EmployeeType } from './api.models';

/** Cor padrão única para todos os turnos (T6, T7, T8, T1–T4, etc.). */
export const SHIFT_DEFAULT_COLOR = {
  background: '#dbeafe',
  color: '#1e40af',
  border: '#93c5fd',
} as const;

export type ScheduleCellKind =
  | 'shift'
  | 'instruction-shift'
  | 't6'
  | 't7'
  | 't8'
  | 'nd'
  | 'folga'
  | 'fs'
  | 'fa'
  | 'fani'
  | 'fp'
  | 'fp-weekend'
  | 'folga-weekend'
  | 'ferias'
  | 'voo'
  | 'simulador'
  | 'curso'
  | 'curso-online'
  | 'cma'
  | 'outro'
  | 'reuniao-assuntos'
  | 'empty'
  | 'other';

export interface ScheduleCellData {
  display: string;
  kind: ScheduleCellKind;
  /** Tipo original quando kind é folga-weekend (cor de folga social no sáb+dom). */
  folgaBaseKind?: ScheduleCellKind;
  /** Solicitação aguardando aprovação do admin. */
  requestPending?: boolean;
  /** Variação azul para diferenciar férias aprovadas de colaboradores distintos. */
  vacationColorIndex?: number;
  /** Curso marcado para também compor o total de turnos. */
  countsAsShift?: boolean;
  /** ID da solicitação pendente (RequestedDayOff, PreAllocation ou Flight). */
  requestId?: string;
  /** Troca de turno ativa (oferta ou aguardando admin). */
  shiftSwap?: {
    id: string;
    status: 'OFFERED' | 'AWAITING_ADMIN';
    role: 'requester' | 'target';
    counterpartName: string;
    counterpartShiftCode: string;
    /** Código do turno nesta célula (lado do colaborador da linha). */
    ownShiftCode?: string;
    requesterName?: string;
    targetName?: string;
    requesterShiftCode?: string;
    targetShiftCode?: string;
    /** Dia do solicitante (ISO). */
    sourceDate?: string;
    /** Dia do colega / destino (ISO). */
    targetDate?: string | null;
    /** Índice de cor do par (0 = vermelho, 1 = azul, …). */
    colorIndex?: number;
  };
  /** Destaque local: dia selecionado como origem/destino da troca (ainda sem oferta). */
  swapSelected?: boolean;
  /** own = vermelho; peer = vermelho escuro. */
  swapSelectedSide?: 'own' | 'peer';
  /** Destaque de um registro específico (admin → escala). */
  swapHighlighted?: boolean;
  /** Turno já trocado e aprovado (canto vermelho discreto). */
  swapApplied?: boolean;
  /** Id da troca que gerou a lingueta (mês/registro). */
  swapAppliedId?: string;
  /** @deprecated use hoverDetail */
  title?: string;
  /** Texto do popup após ~1s com mouse sobre a célula (somente hover, não clique). */
  hoverDetail?: string;
}

export interface EmployeeSummaryStats {
  /** Auditoria interna */
  t6: number;
  t7: number;
  t8: number;
  nd: number;
  /** Resumo operacional principal */
  turnos: number;
  diasTrabalhados: number;
  folgas: number;
  folgaSocial: number;
  folgaSocialOk: boolean;
  fa: number;
  fani: number;
  fp: number;
  ferias: number;
  /** Dias livres para alocação de voo */
  vooDisp: number;
  /** @deprecated use vooDisp */
  disponivel: number;
  maxConsec: number;
  status: 'OK' | 'ATENÇÃO' | 'CRÍTICO';
  /** Regra principal que explica OK / ATENÇÃO / CRÍTICO (ex.: FOLGAS_PAO_ABOVE_MAX (12)). */
  statusReason: string | null;
  voos: number;
  simuladores: number;
  cursos: number;
  /** Cursos já incluídos em turnos, para não duplicar dias trabalhados. */
  cursosComoTurno: number;
  cma: number;
  outros: number;
}

export interface EmployeeRowData {
  employeeId: string;
  name: string;
  type: EmployeeType;
  isCmte?: boolean;
  cells: ScheduleCellData[];
  summary: EmployeeSummaryStats;
}

export interface ScheduleGridGroup {
  type: EmployeeType;
  label: string;
  rows: EmployeeRowData[];
}

export interface ScheduleGridData {
  year: number;
  month: number;
  daysInMonth: number;
  dayNumbers: number[];
  weekdayLabels: string[];
  groups: ScheduleGridGroup[];
}

/** Payload preparado para exportação futura (PDF/PNG/Excel). */
export interface ScheduleExportPayload {
  year: number;
  month: number;
  generatedAt: string;
  grid: ScheduleGridData;
  format: 'pdf' | 'png' | 'xlsx' | null;
}
