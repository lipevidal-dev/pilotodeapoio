import {
  MANUAL_PREALLOC_LABELS,
  normalizeOperationalLabel,
} from "../../domain/schedule/operational-labels.js";
import {
  isPendingPreAllocationNotes,
  isPortalApprovedPreAllocationNotes,
} from "../../domain/schedule/pending-request.js";

const APAO_PORTAL_FOLGA_LABELS = new Set([
  "FOLGA",
  "FOLGA SOCIAL",
  "FS",
  "FOLGA AGRUPADA",
  "FA",
  "FOLGA ANIVERSÁRIO",
  "FANI",
  "ND",
]);

function isApaoPortalFolgaLabel(label: string): boolean {
  const normalized = normalizeOperationalLabel(label).toUpperCase();
  if (APAO_PORTAL_FOLGA_LABELS.has(normalized)) return true;
  return normalized.includes("FOLGA ANIVERS");
}

export function isFpPreAllocationLabel(label: string): boolean {
  const normalized = normalizeOperationalLabel(label).toUpperCase();
  return normalized.includes("FOLGA PEDIDA") || normalized === "FP";
}

/** Pré-alocações visíveis no portal antes da publicação (cadastros manuais + solicitações pendentes). */
export function isPortalManualPreAllocation(
  label: string,
  notes?: string | null,
): boolean {
  if (isPendingPreAllocationNotes(notes)) return true;
  if (isPortalApprovedPreAllocationNotes(notes) && isApaoPortalFolgaLabel(label)) return true;
  const normalized = normalizeOperationalLabel(label).toUpperCase();
  // FP no portal vem só de RequestedDayOff (operationalCadastros), não de preAllocations.
  if (isFpPreAllocationLabel(label)) return false;
  return MANUAL_PREALLOC_LABELS.has(normalized);
}

type PortalCadastroLike = {
  employeeId: string;
  label: string;
  source?: string;
  metadata?: Record<string, unknown>;
};

/** Cadastro operacional visível no portal (própria linha + aprovados de colegas). */
export function isPortalOperationalCadastroVisible(
  cadastro: PortalCadastroLike,
  viewerEmployeeId: string,
  options?: { unpublished?: boolean },
): boolean {
  const isOwn = cadastro.employeeId === viewerEmployeeId;
  const requestStatus = cadastro.metadata?.requestStatus;
  const label = normalizeOperationalLabel(cadastro.label).toUpperCase();

  if (options?.unpublished && (label.includes("VOO") || cadastro.source === "flight")) {
    return requestStatus === "PENDING" && isOwn;
  }

  if (requestStatus === "PENDING") {
    // Solicitação de férias bloqueia visualmente para toda a equipe.
    if (label.includes("FERIAS") || cadastro.source === "vacation") {
      return true;
    }
    return isOwn;
  }

  if (isOwn) {
    if (cadastro.source === "pre_allocation" && isFpPreAllocationLabel(cadastro.label)) {
      return false;
    }
    return true;
  }

  return true;
}
