import { Component } from '@angular/core';

/** Ícone vetorial — avião lateral, preenchimento branco (botão primário laranja). */
@Component({
  selector: 'app-airplane-icon',
  standalone: true,
  template: `
    <svg
      class="airplane-icon"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#fff"
        d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
      />
    </svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 0;
      }

      .airplane-icon {
        width: 1.125rem;
        height: 1.125rem;
        flex-shrink: 0;
      }
    `,
  ],
})
export class AirplaneIconComponent {}
