import type { PortalRequestType } from '../models/api.models';
import type { ScheduleCellData } from '../models/schedule-grid.models';

const PENDING_LABELS: Record<PortalRequestType, string> = {
  FP: 'Folga pedida (FP)',
  VOO: 'Voo',
  SIMULADOR: 'Simulador',
  CURSO: 'Curso Online',
  CMA: 'CMA',
  OUTRO: 'Outro',
  REUNIAO_ASSUNTOS: 'Reunião de assuntos',
  FOLGA: 'Folga',
  FS: 'Folga Social',
  FA: 'Folga Agrupada (FA)',
  FANI: 'FANI (folga aniversário)',
  ND: 'ND',
  FERIAS: 'Férias',
  TURNO: 'Turno',
};

export function portalPendingTypeFromCell(cell: ScheduleCellData): PortalRequestType | null {
  if (!cell.requestPending) return null;
  if ((cell.title ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase() === 'REUNIAO DE ASSUNTOS') {
    return 'REUNIAO_ASSUNTOS';
  }

  switch (cell.kind) {
    case 'fp':
    case 'fp-weekend':
      return 'FP';
    case 'voo':
      return 'VOO';
    case 'simulador':
      return 'SIMULADOR';
    case 'curso':
      return 'CURSO';
    case 'cma':
      return 'CMA';
    case 'outro':
      return 'OUTRO';
    case 'folga':
    case 'folga-weekend':
      return cell.folgaBaseKind === 'fa' ? 'FA' : 'FOLGA';
    case 'fs':
      return 'FS';
    case 'fa':
      return 'FA';
    case 'fani':
      return 'FANI';
    case 'nd':
      return 'ND';
    case 'ferias':
      return 'FERIAS';
    case 'shift':
    case 't6':
    case 't7':
    case 't8':
    case 'other':
      if ((cell.display ?? '').toUpperCase() === 'TRN' || (cell.title ?? '').toUpperCase() === 'TURNO') {
        return 'TURNO';
      }
      return null;
    default:
      return null;
  }
}

export function portalPendingRequestLabel(type: PortalRequestType): string {
  return PENDING_LABELS[type];
}
