import { Component, OnDestroy, OnInit, signal, output } from '@angular/core';
import { BRAND_LOGO_ALT, BRAND_LOGO_SRC } from '../../core/brand';
import {
  activeSeasonalTheme,
  NatalFlybyComponent,
  NatalLogoHatComponent,
  type SeasonalThemeId,
} from './temporada/temporada';

/** Duração total — sequência visível até glow; no Natal espera o trenó cruzar a tela. */
export const LOGIN_TRANSITION_TOTAL_MS = 2800;
export const LOGIN_TRANSITION_NATAL_MS = 7200;

const LOADING_MESSAGES = [
  'Preparando ambiente operacional',
  'Carregando informações',
] as const;

@Component({
  selector: 'app-login-transition',
  standalone: true,
  imports: [NatalFlybyComponent, NatalLogoHatComponent],
  templateUrl: './login-transition.component.html',
  styleUrl: './login-transition.component.scss',
})
export class LoginTransitionComponent implements OnInit, OnDestroy {
  readonly completed = output<void>();
  readonly loadingMessage = signal<string>(LOADING_MESSAGES[0]);
  readonly brandLogoSrc = BRAND_LOGO_SRC;
  readonly brandLogoAlt = BRAND_LOGO_ALT;
  readonly seasonalTheme: SeasonalThemeId = activeSeasonalTheme();

  private completeTimer?: ReturnType<typeof setTimeout>;
  private messageTimer?: ReturnType<typeof setInterval>;
  private messageIndex = 0;

  ngOnInit(): void {
    this.messageTimer = setInterval(() => {
      this.messageIndex = (this.messageIndex + 1) % LOADING_MESSAGES.length;
      this.loadingMessage.set(LOADING_MESSAGES[this.messageIndex]);
    }, 1200);

    const duration =
      this.seasonalTheme === 'natal' ? LOGIN_TRANSITION_NATAL_MS : LOGIN_TRANSITION_TOTAL_MS;
    this.completeTimer = setTimeout(() => this.completed.emit(), duration);
  }

  ngOnDestroy(): void {
    if (this.completeTimer) clearTimeout(this.completeTimer);
    if (this.messageTimer) clearInterval(this.messageTimer);
  }
}
