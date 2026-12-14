import type { EmployeeType, PortalRequestType } from '../models/api.models';

export interface PortalRequestOption {
  type: PortalRequestType;
  label: string;
  icon: string;
}

/** Opções do portal PAO. */
const PAO_PORTAL_REQUEST_OPTIONS: PortalRequestOption[] = [
  { type: 'FP', label: 'Folga pedida (FP)', icon: 'pi pi-calendar-minus' },
  { type: 'FERIAS', label: 'Férias', icon: 'pi pi-sun' },
  { type: 'VOO', label: 'Voo', icon: 'pi pi-send' },
  { type: 'OUTRO', label: 'Outro', icon: 'pi pi-ellipsis-h' },
  { type: 'REUNIAO_ASSUNTOS', label: 'Reunião de assuntos', icon: 'pi pi-users' },
];

/** Opções do portal APAO (pré-alocação). */
const APAO_PORTAL_REQUEST_OPTIONS: PortalRequestOption[] = [
  { type: 'FP', label: 'Folga pedida', icon: 'pi pi-calendar-minus' },
  { type: 'FERIAS', label: 'Férias', icon: 'pi pi-sun' },
  { type: 'FA', label: 'Folga agrupada', icon: 'pi pi-calendar' },
  { type: 'TURNO', label: 'Turno', icon: 'pi pi-clock' },
  { type: 'OUTRO', label: 'Outro', icon: 'pi pi-ellipsis-h' },
  { type: 'REUNIAO_ASSUNTOS', label: 'Reunião de assuntos', icon: 'pi pi-users' },
];

/** Opções de solicitação do portal conforme cargo do colaborador. */
export function buildPortalRequestOptions(employeeType?: EmployeeType): PortalRequestOption[] {
  const cargo = String(employeeType ?? 'PAO').toUpperCase();
  if (cargo.includes('APAO')) return APAO_PORTAL_REQUEST_OPTIONS;
  return PAO_PORTAL_REQUEST_OPTIONS;
}
