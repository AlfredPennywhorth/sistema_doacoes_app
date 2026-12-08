import { getDashboardStats } from '../src/services/databaseService';
import { supabase } from '../src/config/supabase';

jest.mock('../src/config/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

describe('getDashboardStats (regressao TDZ monthNames)', () => {
  const sampleItems = [
    {
      id: 'item-1',
      category: 'Móveis',
      status: 'available',
      collected_at: null,
      created_at: '2026-01-15T12:00:00.000Z',
    },
    {
      id: 'item-2',
      category: 'Roupas',
      status: 'reserved',
      collected_at: null,
      created_at: '2026-02-10T12:00:00.000Z',
    },
    {
      id: 'item-3',
      category: 'Móveis',
      status: 'donated',
      collected_at: '2026-02-20T12:00:00.000Z',
      created_at: '2026-02-18T12:00:00.000Z',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (supabase.from as jest.Mock).mockReturnValue({
      select: jest.fn().mockResolvedValue({ data: sampleItems, error: null }),
    });
  });

  it('filtra por mes sem lancar ReferenceError de TDZ em monthNames', async () => {
    const stats = await getDashboardStats({ month: 'Fev/26' });

    expect(stats).not.toBeNull();
    expect(stats?.total).toBe(2);
    expect(stats?.byStatus).toEqual({ available: 0, reserved: 1, donated: 1 });
    expect(stats?.byCategory).toEqual({ Roupas: 1, Móveis: 1 });
    expect(stats?.allMonths).toEqual(['Jan/26', 'Fev/26']);
  });

  it('filtra por categoria e mes simultaneamente', async () => {
    const stats = await getDashboardStats({ category: 'Móveis', month: 'Fev/26' });

    expect(stats).not.toBeNull();
    expect(stats?.total).toBe(1);
    expect(stats?.byStatus).toEqual({ available: 0, reserved: 0, donated: 1 });
    expect(stats?.byCategory).toEqual({ Móveis: 1 });
  });
});
