import { portalPendingTypeFromCell, portalPendingRequestLabel } from './portal-request.util';

describe('portalPendingTypeFromCell', () => {
  it('mapeia células pendentes para o tipo de solicitação', () => {
    expect(portalPendingTypeFromCell({ display: 'FP', kind: 'fp', requestPending: true })).toBe('FP');
    expect(portalPendingTypeFromCell({ display: 'VOO', kind: 'voo', requestPending: true })).toBe('VOO');
    expect(portalPendingTypeFromCell({ display: 'SIM', kind: 'simulador', requestPending: true })).toBe(
      'SIMULADOR',
    );
    expect(portalPendingTypeFromCell({ display: 'FA', kind: 'fa', requestPending: true })).toBe('FA');
    expect(portalPendingTypeFromCell({ display: 'ND', kind: 'nd', requestPending: true })).toBe('ND');
    expect(portalPendingTypeFromCell({ display: 'FER', kind: 'ferias', requestPending: true })).toBe(
      'FERIAS',
    );
  });

  it('retorna null quando não há solicitação pendente', () => {
    expect(portalPendingTypeFromCell({ display: 'T8', kind: 't8' })).toBeNull();
  });
});

describe('portalPendingRequestLabel', () => {
  it('retorna rótulo legível', () => {
    expect(portalPendingRequestLabel('FP')).toBe('Folga pedida (FP)');
    expect(portalPendingRequestLabel('FERIAS')).toBe('Férias');
  });
});
