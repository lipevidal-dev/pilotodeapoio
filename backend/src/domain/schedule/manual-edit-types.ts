export type ManualAllocationType =
  | "ADM"
  | "FCF"
  | "T1"
  | "T2"
  | "T3"
  | "T4"
  | "T6"
  | "T7"
  | "T8"
  | "T9"
  | "T8_BLOCK"
  | "ND"
  | "FOLGA"
  | "FS"
  | "FA"
  | "FP"
  | "FANI"
  | "VOO"
  | "CURSO"
  | "CURSO_ONLINE"
  | "SIMULADOR"
  | "CMA"
  | "OUTRO"
  | "REUNIAO_ASSUNTOS"
  | "CLEAR";

export type ManualEditMode = "set" | "clear" | "move";

export interface ManualEditConflict {
  code: string;
  message: string;
  requiresConfirmation?: boolean;
}

export interface ManualEditCellRef {
  employeeId: string;
  date: string;
}

export interface ManualEditCellPayload extends ManualEditCellRef {
  type: ManualAllocationType;
  mode: "set" | "clear";
  force?: boolean;
  notes?: string;
  countsAsShift?: boolean;
}

export interface ManualEditRangePayload {
  employeeId: string;
  startDate: string;
  endDate: string;
  type: ManualAllocationType;
  mode: "set" | "clear";
  force?: boolean;
  notes?: string;
  countsAsShift?: boolean;
}

export interface ManualEditMovePayload {
  source: ManualEditCellRef;
  target: ManualEditCellRef;
  mode: "move";
  force?: boolean;
}

export const SHIFT_ALLOCATION_TYPES = new Set<ManualAllocationType>([
  "ADM",
  "FCF",
  "T1",
  "T2",
  "T3",
  "T4",
  "T6",
  "T7",
  "T8",
  "T9",
]);

export const PREALLOC_ALLOCATION_TYPES = new Set<ManualAllocationType>([
  "ND",
  "FOLGA",
  "FS",
  "FA",
  "FP",
  "FANI",
  "CURSO",
  "CURSO_ONLINE",
  "SIMULADOR",
  "CMA",
  "OUTRO",
  "REUNIAO_ASSUNTOS",
]);

export function manualTypeToPreallocLabel(type: ManualAllocationType): string | null {
  switch (type) {
    case "ND":
      return "ND";
    case "FOLGA":
      return "FOLGA";
    case "FS":
      return "FOLGA SOCIAL";
    case "FA":
      return "FOLGA AGRUPADA";
    case "FP":
      return "FOLGA PEDIDA";
    case "FANI":
      return "FOLGA ANIVERSÁRIO";
    case "CURSO":
      return "CURSO";
    case "CURSO_ONLINE":
      return "CURSO ONLINE";
    case "SIMULADOR":
      return "SIMULADOR";
    case "CMA":
      return "CMA";
    case "OUTRO":
      return "OUTRO";
    case "REUNIAO_ASSUNTOS":
      return "REUNIÃO DE ASSUNTOS";
    case "VOO":
      return "VOO";
    default:
      return null;
  }
}

export function iterDateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const last = new Date(Date.UTC(ey, em - 1, ed));
  while (cur <= last) {
    const y = cur.getUTCFullYear();
    const m = String(cur.getUTCMonth() + 1).padStart(2, "0");
    const d = String(cur.getUTCDate()).padStart(2, "0");
    out.push(`${y}-${m}-${d}`);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}
