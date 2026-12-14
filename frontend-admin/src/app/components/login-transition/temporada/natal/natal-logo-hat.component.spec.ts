import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NatalLogoHatComponent } from './natal-logo-hat.component';

describe('NatalLogoHatComponent', () => {
  let fixture: ComponentFixture<NatalLogoHatComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NatalLogoHatComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(NatalLogoHatComponent);
    fixture.detectChanges();
  });

  it('renderiza o gorro do Papai Noel', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.natal-logo-hat')).toBeTruthy();
    expect(el.querySelector('.natal-logo-hat__brim')).toBeTruthy();
    expect(el.querySelector('.natal-logo-hat__cone')).toBeTruthy();
    expect(el.querySelector('.natal-logo-hat__pompom')).toBeTruthy();
  });
});
