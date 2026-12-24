import { findDonationMatches, normalizeWords } from '../src/utils/requestMatches';
import {
  findRequestsMatchingDonation,
  groupRequestsByUser,
  normalizeWords as normalizeWordsServer,
} from '../supabase/functions/notify-matching-requests/matching';

const ME = 'user-1';

const request = (overrides: Record<string, unknown> = {}) => ({
  id: 'req-1',
  user_id: ME,
  category: 'MÓVEIS',
  title: 'Armário de cozinha',
  status: 'open',
  ...overrides,
});

const donation = (overrides: Record<string, unknown> = {}) => ({
  id: 'item-1',
  user_id: 'donor-1',
  category: 'MÓVEIS',
  title: 'Armário branco',
  description: 'Armário de parede em bom estado',
  status: 'available',
  ...overrides,
});

describe('normalizeWords', () => {
  it('ignora acentos, maiúsculas, ligação e plural simples', () => {
    expect(normalizeWords('Mesa e Cadeiras')).toEqual(['mesa', 'cadeira']);
    expect(normalizeWords('Guarda-roupas')).toEqual(['guarda', 'roupa']);
  });

  it('preserva sinônimo curto reconhecido (TV vira televisão)', () => {
    expect(normalizeWords('TV')).toEqual(['televisao']);
    expect(normalizeWords('Televisão 43 polegadas')).toContain('televisao');
    expect(normalizeWordsServer('TV')).toEqual(['televisao']);
  });
});

describe('findDonationMatches', () => {
  it('avisa quando a doação combina com o pedido aberto', () => {
    const matches = findDonationMatches([request()], [donation()], ME);
    expect(matches).toHaveLength(1);
    expect(matches[0].donation.id).toBe('item-1');
    expect(matches[0].requests.map((r) => r.id)).toEqual(['req-1']);
  });

  it('não avisa para outra categoria, mesmo com palavra igual', () => {
    const matches = findDonationMatches(
      [request()],
      [donation({ category: 'OUTROS' })],
      ME,
    );
    expect(matches).toEqual([]);
  });

  it('não avisa para móvel diferente do pedido', () => {
    const matches = findDonationMatches(
      [request({ title: 'Guarda-roupas' })],
      [donation({ title: 'Sofá de dois lugares', description: 'Sofá confortável' })],
      ME,
    );
    expect(matches).toEqual([]);
  });

  it('reconhece sinônimo comum (geladeira/refrigerador)', () => {
    const matches = findDonationMatches(
      [request({ category: 'LINHA BRANCA', title: 'Geladeira' })],
      [donation({ category: 'LINHA BRANCA', title: 'Refrigerador frost free', description: '' })],
      ME,
    );
    expect(matches).toHaveLength(1);
  });

  it('reconhece TV x televisão nos dois sentidos', () => {
    expect(findDonationMatches(
      [request({ category: 'OUTROS', title: 'TV' })],
      [donation({ category: 'OUTROS', title: 'Televisão 43 polegadas', description: '' })],
      ME,
    )).toHaveLength(1);
    expect(findDonationMatches(
      [request({ category: 'OUTROS', title: 'Televisão' })],
      [donation({ category: 'OUTROS', title: 'TV 32', description: '' })],
      ME,
    )).toHaveLength(1);
  });

  it('ignora a própria doação, pedido fechado e item indisponível', () => {
    expect(findDonationMatches([request()], [donation({ user_id: ME })], ME)).toEqual([]);
    expect(findDonationMatches([request({ status: 'fulfilled' })], [donation()], ME)).toEqual([]);
    expect(findDonationMatches([request()], [donation({ status: 'reserved' })], ME)).toEqual([]);
  });

  it('junta pedidos combinados na mesma doação, sem repetir o aviso', () => {
    const matches = findDonationMatches(
      [
        request({ id: 'req-mesa', title: 'Mesa e cadeiras' }),
        request({ id: 'req-cadeira', title: 'Cadeiras para a cozinha' }),
      ],
      [donation({ title: 'Mesa com 4 cadeiras', description: '' })],
      ME,
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].requests.map((r) => r.id)).toEqual(['req-mesa', 'req-cadeira']);
  });
});

describe('paridade cliente (cartão) x servidor (push)', () => {
  // A regra existe nos dois lugares porque a Edge Function não importa de
  // src/. Estes casos rodam nos dois lados: divergência quebra o teste.
  const cases: Array<{ nome: string; req: any; don: any; combina: boolean }> = [
    { nome: 'armário combina', req: request(), don: donation(), combina: true },
    { nome: 'outra categoria não combina', req: request(), don: donation({ category: 'OUTROS' }), combina: false },
    { nome: 'sofá não combina com guarda-roupas', req: request({ title: 'Guarda-roupas' }), don: donation({ title: 'Sofá retrátil', description: '' }), combina: false },
    { nome: 'roupeiro combina com guarda-roupas', req: request({ title: 'Guarda-roupas' }), don: donation({ title: 'Roupeiro 6 portas', description: '' }), combina: true },
    { nome: 'geladeira combina com refrigerador', req: request({ category: 'LINHA BRANCA', title: 'Geladeira' }), don: donation({ category: 'LINHA BRANCA', title: 'Refrigerador', description: '' }), combina: true },
    { nome: 'mesa combina com mesa e cadeiras', req: request({ title: 'Mesa e cadeiras' }), don: donation({ title: 'Mesa de jantar', description: '' }), combina: true },
    { nome: 'TV combina com televisão', req: request({ category: 'OUTROS', title: 'TV' }), don: donation({ category: 'OUTROS', title: 'Televisão 43 polegadas', description: '' }), combina: true },
    { nome: 'televisão combina com TV', req: request({ category: 'OUTROS', title: 'Televisão' }), don: donation({ category: 'OUTROS', title: 'TV 32', description: '' }), combina: true },
    { nome: 'pedido atendido não combina', req: request({ status: 'fulfilled' }), don: donation(), combina: false },
    { nome: 'item reservado não combina', req: request(), don: donation({ status: 'reserved' }), combina: false },
  ];

  it.each(cases)('$nome', ({ req, don, combina }) => {
    const noCliente = findDonationMatches([req], [don], ME).length > 0;
    const noServidor = findRequestsMatchingDonation([req], don).length > 0;
    expect(noCliente).toBe(combina);
    expect(noServidor).toBe(combina);
  });

  it('normalização idêntica nos dois lados', () => {
    for (const texto of ['Mesa e Cadeiras', 'Guarda-roupas', 'ÓRGÃO ELETRÔNICO', 'Geladeira frost-free', 'TV', 'Televisão 43 polegadas']) {
      expect(normalizeWordsServer(texto)).toEqual(normalizeWords(texto));
    }
  });

  it('agrupa pedidos do mesmo solicitante em um aviso só', () => {
    const grouped = groupRequestsByUser([
      request({ id: 'a' }) as any,
      request({ id: 'b' }) as any,
      request({ id: 'c', user_id: 'outra-pessoa' }) as any,
    ]);
    expect([...grouped.keys()].sort()).toEqual([ME, 'outra-pessoa'].sort());
    expect(grouped.get(ME)?.map((r) => r.id)).toEqual(['a', 'b']);
  });
});
