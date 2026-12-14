import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import {
  LOGIN_TRANSITION_NATAL_MS,
  LOGIN_TRANSITION_TOTAL_MS,
  LoginTransitionComponent,
} from './login-transition.component';
import { isNatalSeason } from './temporada/natal/natal.theme';

describe('LoginTransitionComponent', () => {
  let fixture: ComponentFixture<LoginTransitionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginTransitionComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(LoginTransitionComponent);
  });

  it('renderiza logo Piloto de Apoio + ESCALA PAO', () => {
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const logo = el.querySelector('.transition-brand-logo') as HTMLImageElement | null;
    expect(logo).toBeTruthy();
    expect(logo?.src).toContain('logo-piloto-de-apoio.png');
    expect(logo?.alt).toContain('Piloto de Apoio');
    expect(el.querySelector('.transition-escala-title__pao')?.textContent).toContain('PAO');
    expect(el.querySelector('.transition-escala-subtitle')?.textContent).toContain('PLANEJAMENTO');
    expect(el.querySelector('.transition-loading-message')?.textContent).toContain('Preparando');
    expect(el.querySelector('.transition-dots')).toBeTruthy();
  });

  it('no Natal coloca gorro na logo do sistema', () => {
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    if (!isNatalSeason()) {
      expect(el.querySelector('app-natal-logo-hat')).toBeNull();
      return;
    }
    expect(el.querySelector('app-natal-logo-hat')).toBeTruthy();
    expect(el.querySelector('.natal-logo-hat')).toBeTruthy();
  });

  it('emite completed após animação corporativa', fakeAsync(() => {
    let emitted = false;
    fixture.componentInstance.completed.subscribe(() => {
      emitted = true;
    });
    fixture.detectChanges();
    const wait = isNatalSeason() ? LOGIN_TRANSITION_NATAL_MS : LOGIN_TRANSITION_TOTAL_MS;
    tick(wait);
    expect(emitted).toBeTrue();
  }));
});
