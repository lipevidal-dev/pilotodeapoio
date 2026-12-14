/** Datas ISO (YYYY-MM-DD) da troca — funções puras, sem I/O. */

export function isoDayInMonth(iso: string, year: number, month: number): boolean {
  return iso.startsWith(`${year}-${String(month).padStart(2, "0")}-`);
}

export function isNoOpSelfSwap(
  kind: string,
  requesterDates: string[],
  targetDates: string[],
): boolean {
  if (kind !== "SELF") return false;
  if (requesterDates.length < 1 || requesterDates.length !== targetDates.length) return false;
  return requesterDates.every((d, i) => d === targetDates[i]);
}

export function isBlankSwapToken(code: string | null | undefined): boolean {
  const raw = (code ?? "").trim();
  if (!raw) return true;
  return raw.split("+").every((part) => {
    const p = part.trim().toLowerCase();
    return !p || p === "em branco" || p === "-" || p === "—" || p === "–";
  });
}

export type SwapDaySnapshot = {
  assignment: { shiftCode: string; label: string | null } | null;
  preAllocation: {
    label: string;
    notes: string | null;
    startTime: string | null;
    endTime: string | null;
    countsAsShift: boolean;
  } | null;
};

/** Reconstrói o conteúdo do dia a partir do token gravado na oferta (T7, ND, CMA…). */
export function snapshotFromSwapToken(token: string | null | undefined): SwapDaySnapshot {
  const raw = (token ?? "").trim();
  if (isBlankSwapToken(raw)) {
    return { assignment: null, preAllocation: null };
  }
  const code = raw.toUpperCase();
  if (/^T[A-Z0-9]+$/.test(code) || /^TI[A-Z0-9]+$/.test(code)) {
    return { assignment: { shiftCode: code, label: null }, preAllocation: null };
  }
  if (code === "ND") {
    return { assignment: { shiftCode: "ND", label: null }, preAllocation: null };
  }
  const restDays = new Set(["F", "FS", "FA", "FANI", "FP", "FER"]);
  return {
    assignment: null,
    preAllocation: {
      label: raw,
      notes: null,
      startTime: null,
      endTime: null,
      countsAsShift: !restDays.has(code),
    },
  };
}

/**
 * Conteúdo a gravar na célula: usa o snapshot ao vivo se ainda bate com o token da oferta;
 * senão reconstitui pelo token (reaplicar depois de republicar / dia em branco indevido).
 */
export function snapshotForSwapApply(
  live: SwapDaySnapshot,
  storedToken: string | null | undefined,
): SwapDaySnapshot {
  const liveToken = liveDisplayToken(live);
  const stored = (storedToken ?? "").trim();
  if (!isBlankSwapToken(liveToken) && liveToken.toUpperCase() === stored.toUpperCase()) {
    return live;
  }
  return snapshotFromSwapToken(stored);
}

export type PeerSwapPair = { sourceIso: string; targetIso: string };

/** Datas civis que a troca PEER efetivamente troca entre os dois (cada dia, os dois lados). */
export function uniquePeerSwapIsos(pairs: PeerSwapPair[]): string[] {
  return [...new Set(pairs.flatMap((p) => [p.sourceIso, p.targetIso]))].sort();
}

/**
 * Snapshot da pessoa num dia: se o dia foi o que ela ofereceu, usa o token gravado;
 * senão fica o conteúdo ao vivo daquele calendário (o colega pega esse dia).
 */
export function snapshotForPeerOnDate(
  live: SwapDaySnapshot,
  iso: string,
  selectedIsoToToken: Map<string, string>,
): SwapDaySnapshot {
  if (!selectedIsoToToken.has(iso)) return live;
  return snapshotForSwapApply(live, selectedIsoToToken.get(iso));
}

function liveDisplayToken(day: SwapDaySnapshot): string {
  if (day.preAllocation?.label) return day.preAllocation.label.trim();
  const shift = (day.assignment?.shiftCode ?? "").trim();
  if (shift) return shift;
  if (day.assignment?.label) return day.assignment.label.trim();
  return "";
}
