import { Component } from '@angular/core';

@Component({
  selector: 'app-natal-flyby',
  standalone: true,
  templateUrl: './natal-flyby.component.html',
  styleUrl: './natal-flyby.component.scss',
})
export class NatalFlybyComponent {
  readonly trailSparkles = Array.from({ length: 16 }, (_, i) => i);
  readonly pathSparkles = Array.from({ length: 22 }, (_, i) => ({
    i,
    x: 3 + i * 4.4,
    y: 46 + Math.sin(i * 0.72) * 12,
    delay: 0.3 + i * 0.24,
    size: 5 + (i % 3) * 2,
  }));
}
