import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { BRAND_LOGO_ALT, BRAND_LOGO_SRC } from '../../core/brand';
import { ViewportService } from '../../core/viewport.service';
import { RealtimeUpdatesService } from '../../services/realtime-updates.service';

@Component({
  selector: 'app-employee-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './employee-layout.component.html',
  styleUrl: './employee-layout.component.scss',
})
export class EmployeeLayoutComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly viewport = inject(ViewportService);
  private readonly realtime = inject(RealtimeUpdatesService);

  readonly userName = () => this.auth.user()?.name ?? 'Colaborador';
  readonly brandLogoSrc = BRAND_LOGO_SRC;
  readonly brandLogoAlt = BRAND_LOGO_ALT;
  readonly isMobile = this.viewport.isMobile;

  ngOnInit(): void {
    this.realtime.start();
  }

  ngOnDestroy(): void {
    this.realtime.stop();
  }

  logout(): void {
    this.auth.logout();
  }
}
