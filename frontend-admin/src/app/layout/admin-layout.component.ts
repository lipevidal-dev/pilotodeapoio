import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { PendingRequestsBadgeService } from '../services/pending-requests-badge.service';
import { environment } from '../../environments/environment';
import { BRAND_LOGO_ALT, BRAND_LOGO_SRC } from '../core/brand';
import { ViewportService } from '../core/viewport.service';
import { RealtimeUpdatesService } from '../services/realtime-updates.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.scss',
})
export class AdminLayoutComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly viewport = inject(ViewportService);
  private readonly router = inject(Router);
  private readonly pendingBadges = inject(PendingRequestsBadgeService);
  private readonly realtime = inject(RealtimeUpdatesService);

  readonly isMobile = this.viewport.isMobile;
  readonly mobileNavOpen = signal(false);
  readonly systemName = 'Escala Piloto de Apoio v2';
  readonly appVersion = environment.appVersion;
  readonly brandLogoSrc = BRAND_LOGO_SRC;
  readonly brandLogoAlt = BRAND_LOGO_ALT;
  readonly userName = () => this.auth.user()?.name ?? 'Administrador';
  readonly apiLabel = environment.apiBaseUrl;

  readonly navSections: NavSection[] = [
    {
      items: [
        { label: 'Dashboard', icon: 'pi pi-home', route: '/dashboard' },
        { label: 'Escala', icon: 'pi pi-calendar', route: '/escala' },
      ],
    },
    {
      title: 'Cadastros Operacionais',
      items: [
        { label: 'Férias', icon: 'pi pi-sun', route: '/cadastros/ferias' },
        { label: 'Folgas Pedidas', icon: 'pi pi-calendar-minus', route: '/cadastros/folgas-pedidas' },
        { label: 'Voos', icon: 'pi pi-send', route: '/cadastros/voos' },
        { label: 'Simulador', icon: 'pi pi-desktop', route: '/cadastros/simulador' },
        { label: 'Curso Online', icon: 'pi pi-book', route: '/cadastros/curso' },
        { label: 'CMA', icon: 'pi pi-heart', route: '/cadastros/cma' },
        { label: 'Troca de Turno', icon: 'pi pi-sync', route: '/cadastros/troca-turno' },
        { label: 'Outros', icon: 'pi pi-ellipsis-h', route: '/cadastros/outros' },
      ],
    },
    {
      title: 'Configurações',
      items: [
        { label: 'Funcionários', icon: 'pi pi-users', route: '/funcionarios' },
        { label: 'Cargos', icon: 'pi pi-briefcase', route: '/configuracoes/cargos' },
        { label: 'Turnos', icon: 'pi pi-clock', route: '/configuracoes/turnos' },
        { label: 'Motor de Escala', icon: 'pi pi-bolt', route: '/configuracoes/motor-escala' },
        { label: 'Meu perfil', icon: 'pi pi-id-card', route: '/configuracoes/perfil' },
      ],
    },
  ];

  constructor() {
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => {
        this.closeMobileNav();
        // Atualiza os badges ao navegar — cobre aprovar/rejeitar sem esperar o polling.
        this.pendingBadges.refresh();
      });
  }

  ngOnInit(): void {
    this.pendingBadges.start();
    this.realtime.start();
  }

  ngOnDestroy(): void {
    this.pendingBadges.stop();
    this.realtime.stop();
  }

  pendingCount(route: string): number {
    return this.pendingBadges.countForRoute(route);
  }

  toggleMobileNav(): void {
    this.mobileNavOpen.update((open) => !open);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  navigateFromDrawer(route: string): void {
    void this.router.navigateByUrl(route);
  }

  isRouteActive(route: string): boolean {
    return this.router.isActive(route, route === '/dashboard');
  }

  logout(): void {
    this.auth.logout();
  }
}
