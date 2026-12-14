import {
  portalFpLimitMessage,
  wouldExceedPortalFpLimit,
} from './portal-fp-limit.util';

describe('portal-fp-limit.util', () => {
  it('bloqueia quando soma excede o limite mensal', () => {
    expect(wouldExceedPortalFpLimit(0, 4, 3)).toBeTrue();
    expect(wouldExceedPortalFpLimit(2, 2, 3)).toBeTrue();
    expect(wouldExceedPortalFpLimit(3, 1, 3)).toBeTrue();
  });

  it('permite até o limite exato', () => {
    expect(wouldExceedPortalFpLimit(0, 3, 3)).toBeFalse();
    expect(wouldExceedPortalFpLimit(2, 1, 3)).toBeFalse();
  });

  it('expõe mensagem amigável ao colaborador', () => {
    expect(portalFpLimitMessage(3)).toBe('No máximo são permitidas 3 folgas pedidas no mês.');
  });
});
