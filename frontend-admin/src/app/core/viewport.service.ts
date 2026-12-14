import { Injectable, signal } from '@angular/core';

const MOBILE_QUERY = '(max-width: 767px)';

@Injectable({ providedIn: 'root' })
export class ViewportService {
  readonly isMobile = signal(this.readMatches());

  constructor() {
    if (typeof window === 'undefined') return;

    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
    mq.addEventListener('change', onChange);
  }

  private readMatches(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(MOBILE_QUERY).matches;
  }
}
