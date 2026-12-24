// databaseService importa o cliente Supabase; no teste da lógica pura
// ele é mockado, como nos demais testes do repositório.
jest.mock('../src/config/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    auth: { getUser: jest.fn() },
  },
}));

import { buildCreateDonationParams } from '../src/services/databaseService';

describe('buildCreateDonationParams', () => {
  it('mapeia reference do formulário para p_reference_point e não deixa undefined', () => {
    // Formato que src/app/donate/new.tsx entrega: structuredAddress
    // espalhado (campo `reference`), sem complement.
    const params = buildCreateDonationParams({
      title: 'Roupeiro 6 portas',
      category: 'MÓVEIS',
      description: 'Em bom estado',
      ttl_days: 7,
      latitude: null,
      longitude: null,
      warehouse_id: null,
      request_id: null,
      image_url: null,
      is_urgent: false,
      pickup_instructions: '',
      cep: '00000-000',
      street: 'Rua Exemplo',
      number: '23',
      neighborhood: 'Jardim Exemplo',
      city: 'São Paulo',
      state: 'SP',
      reference: 'Próximo à padaria',
    });

    expect(params.p_reference_point).toBe('Próximo à padaria');
    expect(params.p_complement).toBeNull();
    expect(Object.keys(params)).toHaveLength(19);
    for (const [key, value] of Object.entries(params)) {
      expect([key, value]).not.toContain(undefined);
    }
  });

  it('aceita reference_point direto e aplica os defaults de ttl/urgente/request', () => {
    const params = buildCreateDonationParams({
      title: 'Mesa',
      category: 'MÓVEIS',
      reference_point: 'Portão azul',
    });

    expect(params.p_reference_point).toBe('Portão azul');
    expect(params.p_ttl_days).toBe(7);
    expect(params.p_is_urgent).toBe(false);
    expect(params.p_request_id).toBeNull();
    for (const value of Object.values(params)) {
      expect(value).not.toBeUndefined();
    }
  });
});
