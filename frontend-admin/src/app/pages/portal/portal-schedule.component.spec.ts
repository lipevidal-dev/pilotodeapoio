import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { PortalScheduleComponent } from './portal-schedule.component';
import { environment } from '../../../environments/environment';

describe('PortalScheduleComponent', () => {
  let fixture: ComponentFixture<PortalScheduleComponent>;
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalScheduleComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalScheduleComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
  });

  it('carrega escala do portal ao iniciar', () => {
    const now = new Date();
    const profileReq = http.expectOne(`${base}/portal/profile`);
    profileReq.flush({ user: { id: 'u1', name: 'Demo', email: 'a@b.c', role: 'OPERATOR' }, employeeId: 'e1' });

    const req = http.expectOne(
      (r) =>
        r.method === 'GET' &&
        r.url.startsWith(`${base}/portal/schedules/${now.getFullYear()}/${now.getMonth() + 1}`),
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      scheduleMonth: { id: 'sm1', year: now.getFullYear(), month: now.getMonth() + 1, status: 'GENERATED' },
      employees: [],
      shifts: [],
      assignments: [],
      preAllocations: [],
      operationalCadastros: [],
      isPublished: false,
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.scheduleData()?.scheduleMonth.status).toBe('GENERATED');
    expect(fixture.componentInstance.isPublished()).toBe(false);
  });
});
