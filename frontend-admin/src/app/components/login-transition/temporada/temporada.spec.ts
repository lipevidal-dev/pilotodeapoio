import { activeSeasonalTheme } from './temporada';
import { isNatalSeason } from './natal/natal.theme';

describe('temporada da transição de login', () => {
  it('ativa Natal em dezembro, inclusive no dia 25', () => {
    expect(isNatalSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isNatalSeason(new Date(2026, 11, 9))).toBe(true);
    expect(isNatalSeason(new Date(2026, 11, 25))).toBe(true);
    expect(isNatalSeason(new Date(2026, 11, 26))).toBe(true);
    expect(activeSeasonalTheme(new Date(2026, 11, 25))).toBe('natal');
  });

  it('não aplica Natal fora da janela', () => {
    expect(isNatalSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isNatalSeason(new Date(2026, 11, 27))).toBe(false);
    expect(isNatalSeason(new Date(2027, 0, 1))).toBe(false);
    expect(activeSeasonalTheme(new Date(2026, 5, 12))).toBeNull();
  });
});
