import { addDays } from "../rules/dates.js";
import { birthdayInMonth, FANI_LABEL } from "../rules/birthday.js";
import { normalizeOperationalLabel } from "./operational-labels.js";

export const BIRTHDAY_FANI_AUTO_NOTE = "auto:birthday-fani";
export const POST_FANI_FOLGA_AUTO_NOTE = "auto:post-fani-folga";

export interface BirthdayFaniPlanRow {
  date: string;
  label: string;
  notes: string;
}

const FANILabelUpper = FANI_LABEL.toUpperCase();

function isFaniLabel(label: string): boolean {
  const upper = normalizeOperationalLabel(label).toUpperCase();
  return upper === FANILabelUpper || upper === "FANI";
}

/** Labels que impedem FANI automática no dia do aniversário. */
function blocksBirthdayFani(label: string): boolean {
  const upper = normalizeOperationalLabel(label).toUpperCase();
  if (isFaniLabel(label)) return false;
  return (
    upper === "FÉRIAS" ||
    upper === "FERIAS" ||
    upper === "VOO" ||
    upper === "FOLGA PEDIDA" ||
    upper === "FP"
  );
}

function dayHasBlock(blocksByDate: ReadonlyMap<string, string>, date: string): boolean {
  const label = blocksByDate.get(date);
  return label != null && label.length > 0;
}

/**
 * Planeja FANI e folga pós-FANI para um funcionário em um mês.
 * `blocksByDate` — labels já ocupando o dia (pré-alocações, férias, voos, etc.).
 * `prevMonthFaniDate` — data FANI no fim do mês anterior (continuidade cross-month).
 */
export function planBirthdayFaniForMonth(params: {
  birthDate: string | null | undefined;
  year: number;
  month: number;
  blocksByDate: ReadonlyMap<string, string>;
  prevMonthFaniDate?: string | null;
}): BirthdayFaniPlanRow[] {
  const rows: BirthdayFaniPlanRow[] = [];
  const faniDay = birthdayInMonth(params.birthDate, params.year, params.month);

  if (faniDay) {
    const existing = params.blocksByDate.get(faniDay);
    if (!existing) {
      rows.push({ date: faniDay, label: FANI_LABEL, notes: BIRTHDAY_FANI_AUTO_NOTE });
    } else if (isFaniLabel(existing)) {
      // já existe FANI manual ou automática
    } else if (!blocksBirthdayFani(existing)) {
      rows.push({ date: faniDay, label: FANI_LABEL, notes: BIRTHDAY_FANI_AUTO_NOTE });
    }
  }

  const daysInMonth = new Date(params.year, params.month, 0).getDate();
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mo = String(params.month).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    const day = `${params.year}-${mo}-${dd}`;
    const prev = addDays(day, -1);
    const prevIsFani =
      (faniDay != null && prev === faniDay) ||
      (params.prevMonthFaniDate != null && prev === params.prevMonthFaniDate);
    if (!prevIsFani) continue;
    if (dayHasBlock(params.blocksByDate, day)) continue;
    rows.push({ date: day, label: "FOLGA", notes: POST_FANI_FOLGA_AUTO_NOTE });
  }

  return rows;
}

export function isAutoBirthdayFaniNote(notes: string | null | undefined): boolean {
  return notes === BIRTHDAY_FANI_AUTO_NOTE || notes === POST_FANI_FOLGA_AUTO_NOTE;
}

export function blocksBirthdayFaniLabel(label: string): boolean {
  return blocksBirthdayFani(label);
}
