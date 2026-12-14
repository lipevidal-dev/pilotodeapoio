import { isoDateKey } from "../../domain/rules/date-keys.js";
import {
  deduplicateOperationalCadastros,
  operationalLabelPriority,
} from "../../domain/rules/operational-cadastro-priority.js";
import { isPendingPreAllocationNotes } from "../../domain/schedule/pending-request.js";

export type OperationalCadastroSource =
  | "vacation"
  | "requested_day_off"
  | "flight"
  | "pre_allocation";

export interface OperationalCadastroDisplay {
  id: string;
  employeeId: string;
  date: string;
  label: string;
  source: OperationalCadastroSource;
  sourceId?: string;
  priority?: number;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}

const PRE_ALLOC_LABELS = new Set(["SIMULADOR", "CURSO", "CMA", "OUTRO", "REUNIÃO DE ASSUNTOS", "FOLGA PEDIDA", "FP"]);

/** Labels APAO solicitados pelo portal — só entram em operationalCadastros enquanto pendentes. */
const APAO_PORTAL_PENDING_LABELS = new Set([
  "FOLGA",
  "FOLGA SOCIAL",
  "FOLGA AGRUPADA",
  "FOLGA ANIVERSÁRIO",
  "FANI",
  "ND",
]);

function isApaoPortalPendingLabel(label: string): boolean {
  const n = label.toUpperCase();
  if (APAO_PORTAL_PENDING_LABELS.has(n)) return true;
  return n.includes("FOLGA ANIVERS");
}

function toIsoNoon(date: string): string {
  if (date.includes("T")) return date;
  return `${date}T12:00:00.000Z`;
}

export function buildOperationalCadastroDisplay(input: {
  vacationDays: Array<{ employeeUuid: string; date: string }>;
  pendingVacations?: Array<{ id: string; employeeUuid: string; date: string; notes?: string }>;
  approvedDayOffs: Array<{ employeeUuid: string; date: string }>;
  pendingDayOffs?: Array<{ id: string; employeeUuid: string; date: string; notes?: string }>;
  flightDays: Array<{
    id?: string;
    employeeUuid: string;
    date: string;
    description?: string;
    source?: string;
  }>;
  preAllocations: Array<{
    id: string;
    employeeId: string;
    date: Date;
    label: string;
    notes?: string | null;
  }>;
}): OperationalCadastroDisplay[] {
  const out: OperationalCadastroDisplay[] = [];
  const approvedFpKeys = new Set(
    input.approvedDayOffs.map((fp) => `${fp.employeeUuid}|${fp.date}`),
  );
  const requestedFpKeys = new Set([
    ...input.approvedDayOffs.map((fp) => `${fp.employeeUuid}|${fp.date}`),
    ...(input.pendingDayOffs ?? []).map((fp) => `${fp.employeeUuid}|${fp.date}`),
  ]);
  const approvedVacationKeys = new Set(
    input.vacationDays.map((v) => `${v.employeeUuid}|${v.date}`),
  );

  for (const v of input.vacationDays) {
    const sourceId = `${v.employeeUuid}|${v.date}`;
    out.push({
      id: `vacation-${sourceId}`,
      employeeId: v.employeeUuid,
      date: toIsoNoon(v.date),
      label: "FÉRIAS",
      source: "vacation",
      sourceId,
      priority: operationalLabelPriority("FÉRIAS"),
      metadata: { requestStatus: "APPROVED" },
    });
  }

  for (const v of input.pendingVacations ?? []) {
    const key = `${v.employeeUuid}|${v.date}`;
    if (approvedVacationKeys.has(key)) continue;
    out.push({
      id: `vacation-pending-${v.id}-${v.date}`,
      employeeId: v.employeeUuid,
      date: toIsoNoon(v.date),
      label: "FÉRIAS",
      source: "vacation",
      sourceId: v.id,
      priority: operationalLabelPriority("FÉRIAS"),
      notes: v.notes ?? null,
      metadata: { requestStatus: "PENDING", requestId: v.id },
    });
  }

  for (const fp of input.approvedDayOffs) {
    const sourceId = `${fp.employeeUuid}|${fp.date}`;
    out.push({
      id: `fp-${sourceId}`,
      employeeId: fp.employeeUuid,
      date: toIsoNoon(fp.date),
      label: "FOLGA PEDIDA",
      source: "requested_day_off",
      sourceId,
      priority: operationalLabelPriority("FOLGA PEDIDA"),
      metadata: { requestStatus: "APPROVED" },
    });
  }

  for (const fp of input.pendingDayOffs ?? []) {
    const sourceId = fp.id;
    const key = `${fp.employeeUuid}|${fp.date}`;
    if (approvedFpKeys.has(key)) continue;
    out.push({
      id: `fp-pending-${sourceId}`,
      employeeId: fp.employeeUuid,
      date: toIsoNoon(fp.date),
      label: "FOLGA PEDIDA",
      source: "requested_day_off",
      sourceId,
      priority: operationalLabelPriority("FOLGA PEDIDA"),
      notes: fp.notes ?? null,
      metadata: { requestStatus: "PENDING", requestId: fp.id },
    });
  }

  for (const f of input.flightDays) {
    const sourceId = f.id ?? `flight-${f.employeeUuid}-${f.date}`;
    const isPending = f.source === "REQUEST";
    out.push({
      id: `flight-${sourceId}`,
      employeeId: f.employeeUuid,
      date: toIsoNoon(f.date),
      label: "VOO",
      source: "flight",
      sourceId,
      priority: operationalLabelPriority("VOO"),
      notes: f.description ?? null,
      metadata: {
        flightSource: f.source,
        requestStatus: isPending ? "PENDING" : "APPROVED",
        ...(f.id ? { requestId: f.id } : {}),
      },
    });
  }

  for (const p of input.preAllocations) {
    const label = p.label.toUpperCase();
    const pending = isPendingPreAllocationNotes(p.notes);
    const isCadastroPrealloc =
      PRE_ALLOC_LABELS.has(label) || label.includes("FOLGA PEDIDA") || label === "FP";
    const isPendingApaoPortal = pending && isApaoPortalPendingLabel(p.label);
    if (!isCadastroPrealloc && !isPendingApaoPortal) {
      continue;
    }
    const displayLabel = label.includes("FOLGA PEDIDA") || label === "FP" ? "FOLGA PEDIDA" : p.label;
    const fpKey = `${p.employeeId}|${isoDateKey(p.date)}`;
    if (displayLabel === "FOLGA PEDIDA" && requestedFpKeys.has(fpKey)) {
      continue;
    }
    out.push({
      id: p.id,
      employeeId: p.employeeId,
      date: toIsoNoon(isoDateKey(p.date)),
      label: isPendingApaoPortal ? p.label : displayLabel,
      source: "pre_allocation",
      sourceId: p.id,
      priority: operationalLabelPriority(p.label),
      notes: p.notes ?? null,
      metadata: pending ? { requestStatus: "PENDING", requestId: p.id } : undefined,
    });
  }

  return deduplicateOperationalCadastros(out);
}
