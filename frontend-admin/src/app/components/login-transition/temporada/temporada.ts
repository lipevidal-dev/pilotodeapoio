import { isNatalSeason } from './natal/natal.theme';

export type SeasonalThemeId = 'natal' | null;

export { isNatalSeason } from './natal/natal.theme';
export { NatalLogoHatComponent } from './natal/natal-logo-hat.component';
export { NatalFlybyComponent } from './natal/natal-flyby.component';

/** Tema momentâneo da transição de login, conforme a data local. */
export function activeSeasonalTheme(now: Date = new Date()): SeasonalThemeId {
  if (isNatalSeason(now)) return 'natal';
  return null;
}
