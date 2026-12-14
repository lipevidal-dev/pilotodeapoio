/** Turnos disponíveis para preferência mensal no portal — PAO. */
export const PAO_PORTAL_PREFERENCE_SHIFT_CODES = ["T6", "T7", "T8"] as const;

/** Turnos disponíveis para preferência mensal no portal — APAO. */
export const APAO_PORTAL_PREFERENCE_SHIFT_CODES = ["T1", "T2", "T3", "T4"] as const;

export function portalPreferenceShiftCodesFor(employeeType: string): Set<string> {
  const cargo = String(employeeType ?? "").trim().toUpperCase();
  const codes =
    cargo === "APAO" ? APAO_PORTAL_PREFERENCE_SHIFT_CODES : PAO_PORTAL_PREFERENCE_SHIFT_CODES;
  return new Set(codes);
}
