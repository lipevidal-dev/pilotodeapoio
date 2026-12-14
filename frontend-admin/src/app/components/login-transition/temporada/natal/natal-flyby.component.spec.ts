import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NatalFlybyComponent } from './natal-flyby.component';

describe('NatalFlybyComponent', () => {
  let fixture: ComponentFixture<NatalFlybyComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NatalFlybyComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(NatalFlybyComponent);
    fixture.detectChanges();
  });

  it('mostra o trenó e os brilhos da passagem', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.natal-sleigh__art')).toBeTruthy();
    expect(el.querySelectorAll('.natal-dust').length).toBe(22);
    expect(el.querySelectorAll('.natal-trail-spark').length).toBe(16);
  });
});
