import { buildWarehouseSearchQuery, parseWarehouseGeocodeResults } from './warehouseGeocoding';

describe('parseWarehouseGeocodeResults', () => {
  it('aceita um ponto no estado de Sao Paulo com latitude/longitude em ordem correta', () => {
    expect(parseWarehouseGeocodeResults({
      features: [{
        geometry: { type: 'Point', coordinates: [-46.62, -23.55] },
        properties: { street: 'Rua teste', housenumber: '350', city: 'São Paulo', state: 'São Paulo' },
      }],
    })).toEqual([{
      longitude: -46.62,
      latitude: -23.55,
      label: 'Rua teste, 350 — São Paulo — São Paulo',
    }]);
  });

  it('ignora dados inválidos, fora de Sao Paulo e pontos duplicados', () => {
    const candidate = {
      geometry: { type: 'Point', coordinates: [-46.62, -23.55] },
      properties: { name: 'Almoxarifado' },
    };
    expect(parseWarehouseGeocodeResults({
      features: [
        candidate,
        candidate,
        { geometry: { type: 'Point', coordinates: [-58.4, -34.6] } },
        { geometry: { type: 'Point', coordinates: [null, 999] } },
      ],
    })).toEqual([{ longitude: -46.62, latitude: -23.55, label: 'Almoxarifado' }]);
  });

  it('nao transforma respostas malformadas em coordenadas inventadas', () => {
    expect(parseWarehouseGeocodeResults(null)).toEqual([]);
    expect(parseWarehouseGeocodeResults({ features: 'not-an-array' })).toEqual([]);
    expect(parseWarehouseGeocodeResults({ features: [{ properties: { name: 'Sem localizacao' } }] })).toEqual([]);
  });
});

describe('buildWarehouseSearchQuery', () => {
  it('preserva o municipio informado fora da capital sem substituir por Sao Paulo', () => {
    expect(buildWarehouseSearchQuery('Rua Barão de Jaguara, 100, Centro, Campinas, SP')).toBe(
      'Rua Barão de Jaguara, 100, Centro, Campinas, SP, Brasil'
    );
  });

  it('adiciona SP e Brasil quando o endereco nao informa estado nem pais', () => {
    expect(buildWarehouseSearchQuery('Rua Rui Martins, 350, Alto da Mooca')).toBe(
      'Rua Rui Martins, 350, Alto da Mooca, SP, Brasil'
    );
  });

  it('mantem o endereco intacto quando ja inclui Brasil', () => {
    expect(buildWarehouseSearchQuery('Av. Ana Costa, 200, Santos, SP, Brasil')).toBe(
      'Av. Ana Costa, 200, Santos, SP, Brasil'
    );
  });
});
