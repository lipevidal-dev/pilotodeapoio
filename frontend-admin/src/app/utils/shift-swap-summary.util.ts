import type { ShiftSwapRequest } from '../models/api.models';

function isoDayKey(iso: string | null | undefined): string {
  return String(iso ?? '').slice(0, 10);
}

/** SELF no-op (mesmo dia na origem e no destino) — não entra no histórico visual. */
export function isNoOpSelfSwapRow(row: ShiftSwapRequest): boolean {
  if (row.kind !== 'SELF') return false;
  const source = row.requesterDates?.length ? row.requesterDates : [row.date];
  const target = row.targetDates?.length
    ? row.targetDates
    : [row.targetDate ?? row.date];
  if (source.length < 1 || source.length !== target.length) return false;
  return source.every((d, i) => isoDayKey(d) === isoDayKey(target[i]));
}

export function swapCellLabel(code: string | null | undefined): string {
  const raw = (code ?? '').trim();
  if (!raw || raw === '—' || raw === '-' || raw.toLowerCase() === 'em branco') {
    return 'dia em branco';
  }
  return raw
    .split('+')
    .map((part) => {
      const p = part.trim();
      if (!p || p === '—' || p === '-' || p.toLowerCase() === 'em branco') return 'dia em branco';
      return p;
    })
    .join('+');
}

function dayNum(iso: string | null | undefined): string {
  if (!iso) return '?';
  const n = Number(String(iso).slice(8, 10));
  return Number.isInteger(n) && n >= 1 ? String(n) : '?';
}

function codesFor(joined: string | null | undefined, count: number): string[] {
  const parts = (joined ?? '').split('+').map((p) => p.trim());
  return Array.from({ length: count }, (_, i) => parts[i] ?? parts[0] ?? '');
}

export function swapSidePairs(
  row: ShiftSwapRequest,
  side: 'requester' | 'target',
): Array<{ day: string; code: string }> {
  const dates =
    side === 'requester'
      ? row.requesterDates?.length
        ? row.requesterDates
        : [row.date]
      : row.targetDates?.length
        ? row.targetDates
        : [row.targetDate ?? row.date];
  const codes = codesFor(
    side === 'requester' ? row.requesterShiftCode : row.targetShiftCode,
    dates.length,
  );
  return dates.map((iso, i) => ({
    day: dayNum(iso),
    code: swapCellLabel(codes[i]),
  }));
}

export function formatSwapSide(row: ShiftSwapRequest, side: 'requester' | 'target'): string {
  return swapSidePairs(row, side)
    .map((p) => `${p.day}=${p.code}`)
    .join(',');
}

/** "Fulano trocou os dias (13=T6,14=T7) com Ciclano (11=T3,12=dia em branco)." */
export function formatShiftSwapSentence(row: ShiftSwapRequest): string {
  const left = formatSwapSide(row, 'requester');
  const right = formatSwapSide(row, 'target');
  if (row.kind === 'SELF') {
    return `${row.requesterName} realocou os dias (${left}) para (${right}).`;
  }
  return `${row.requesterName} trocou os dias (${left}) com ${row.targetName} (${right}).`;
}

/** Hover da célula já aceita: o que foi trocado, não "Turno T6". */
export function formatApprovedSwapHover(swap: {
  kind?: string;
  requesterName: string;
  requesterShiftCode: string;
  targetName: string;
  targetShiftCode: string;
  requesterDates?: string[];
  targetDates?: string[];
  date: string;
  targetDate?: string | null;
}): string {
  const row = {
    kind: swap.kind === 'SELF' ? 'SELF' : 'PEER',
    requesterName: swap.requesterName,
    requesterShiftCode: swap.requesterShiftCode,
    targetName: swap.targetName,
    targetShiftCode: swap.targetShiftCode,
    requesterDates: swap.requesterDates,
    targetDates: swap.targetDates,
    date: swap.date,
    targetDate: swap.targetDate ?? null,
  } as ShiftSwapRequest;
  return `Troca aceita\n${formatShiftSwapSentence(row)}`;
}
