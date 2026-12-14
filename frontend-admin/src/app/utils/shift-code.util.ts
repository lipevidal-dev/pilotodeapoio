export type RateioShiftCode = 'T6' | 'T7' | 'T8' | 'T9';

export type ApaoPreferenceShiftCode = 'T1' | 'T2' | 'T3' | 'T4';

export const RATEIO_SHIFT_CODES: readonly RateioShiftCode[] = ['T6', 'T7', 'T8', 'T9'];

/** Turnos exibidos na preferência mensal do portal e no cadastro APAO. */
export const APAO_PREFERENCE_SHIFT_CODES: readonly ApaoPreferenceShiftCode[] = ['T1', 'T2', 'T3', 'T4'];

/** Turnos exibidos na preferência mensal do portal PAO (sem T9). */
export const PAO_PORTAL_PREFERENCE_SHIFT_CODES: readonly RateioShiftCode[] = ['T6', 'T7', 'T8'];

const APAO_PREFERENCE_SHIFT_CODE_SET = new Set<string>(APAO_PREFERENCE_SHIFT_CODES);

const PAO_PORTAL_PREFERENCE_SHIFT_CODE_SET = new Set<string>(PAO_PORTAL_PREFERENCE_SHIFT_CODES);

const RATEIO_SHIFT_CODE_SET = new Set<string>(RATEIO_SHIFT_CODES);

export function isRateioShiftCode(code: string): code is RateioShiftCode {
  return RATEIO_SHIFT_CODE_SET.has(code.toUpperCase());
}

export function asRateioShiftCode(code: string): RateioShiftCode | null {
  const upper = code.toUpperCase();
  return isRateioShiftCode(upper) ? upper : null;
}

export const RATEIO_SHIFT_ORDER = new Map<RateioShiftCode, number>(
  RATEIO_SHIFT_CODES.map((code, index) => [code, index]),
);

export function isApaoPreferenceShiftCode(code: string): code is ApaoPreferenceShiftCode {
  return APAO_PREFERENCE_SHIFT_CODE_SET.has(code.toUpperCase());
}

export function isPaoPortalPreferenceShiftCode(code: string): boolean {
  return PAO_PORTAL_PREFERENCE_SHIFT_CODE_SET.has(code.toUpperCase());
}

export function preferenceShiftCodesForCargo(cargoCode: string): readonly string[] {
  return cargoCode.toUpperCase() === 'APAO'
    ? APAO_PREFERENCE_SHIFT_CODES
    : PAO_PORTAL_PREFERENCE_SHIFT_CODES;
}
