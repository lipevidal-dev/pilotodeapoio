export const PORTAL_FP_MONTHLY_LIMIT_DEFAULT = 3;

export const PORTAL_FP_LIMIT_MESSAGE =
  'No máximo são permitidas 3 folgas pedidas no mês.';

export function portalFpLimitMessage(limit = PORTAL_FP_MONTHLY_LIMIT_DEFAULT): string {
  return `No máximo são permitidas ${limit} folgas pedidas no mês.`;
}

export function wouldExceedPortalFpLimit(
  currentCount: number,
  additionalCount: number,
  limit = PORTAL_FP_MONTHLY_LIMIT_DEFAULT,
): boolean {
  return currentCount + additionalCount > limit;
}
