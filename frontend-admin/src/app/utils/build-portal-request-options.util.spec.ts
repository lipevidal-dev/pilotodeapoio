import { buildPortalRequestOptions } from './build-portal-request-options.util';

describe('buildPortalRequestOptions', () => {
  it('expõe FP, Férias, Voo e Outro para PAO', () => {
    const options = buildPortalRequestOptions('PAO');
    expect(options.map((o) => o.type)).toEqual(['FP', 'FERIAS', 'VOO', 'OUTRO', 'REUNIAO_ASSUNTOS']);
  });

  it('expõe FP, FA, Turno e Outro para APAO', () => {
    const options = buildPortalRequestOptions('APAO');
    expect(options.map((o) => o.type)).toEqual(['FP', 'FERIAS', 'FA', 'TURNO', 'OUTRO', 'REUNIAO_ASSUNTOS']);
  });
});
