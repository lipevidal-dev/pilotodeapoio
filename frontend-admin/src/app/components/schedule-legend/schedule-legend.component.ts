import { Component } from '@angular/core';

interface LegendItem {
  id: string;
  label: string;
  cssClass: string;
}

@Component({
  selector: 'app-schedule-legend',
  standalone: true,
  templateUrl: './schedule-legend.component.html',
  styleUrl: './schedule-legend.component.scss',
})
export class ScheduleLegendComponent {
  readonly items: LegendItem[] = [
    { id: 'turno', label: 'Turno', cssClass: 'cell-shift' },
    { id: 'instruction', label: 'Instrução', cssClass: 'cell-instruction' },
    { id: 'nd', label: 'Não disponível', cssClass: 'cell-nd' },
    { id: 'folga', label: 'Folga', cssClass: 'cell-folga' },
    { id: 'fs', label: 'Folga Social', cssClass: 'cell-fs' },
    { id: 'fa', label: 'Folga Agrupada', cssClass: 'cell-fa' },
    { id: 'fani', label: 'Folga Aniversário', cssClass: 'cell-fani' },
    { id: 'fp', label: 'Folga Pedida', cssClass: 'cell-fp' },
    { id: 'folga-weekend', label: 'Folga Sáb+Dom', cssClass: 'cell-folga-weekend' },
    { id: 'ferias', label: 'Férias', cssClass: 'cell-ferias' },
    { id: 'voo', label: 'Voo', cssClass: 'cell-voo' },
    { id: 'sim', label: 'Simulador', cssClass: 'cell-simulador' },
    { id: 'curso', label: 'Curso', cssClass: 'cell-curso' },
    { id: 'curso-online', label: 'Curso Online', cssClass: 'cell-curso-online' },
    { id: 'cma', label: 'CMA', cssClass: 'cell-cma' },
    { id: 'outro', label: 'Outro', cssClass: 'cell-outro' },
    { id: 'reuniao-assuntos', label: 'RA · Reunião de assuntos', cssClass: 'cell-reuniao-assuntos' },
  ];
}
