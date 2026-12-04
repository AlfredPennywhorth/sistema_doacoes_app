import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import DonationDetailScreen from '../src/app/donate/[id]';
import { useAuth } from '../src/hooks/useAuth';
import { getDonationById, getProfile } from '../src/services/databaseService';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'item-1' }),
  useRouter: () => ({ back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('../src/hooks/useAuth', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../src/services/databaseService', () => ({
  getDonationById: jest.fn(),
  getProfile: jest.fn(),
  confirmDonationPickupRelease: jest.fn(),
  confirmItemCollection: jest.fn(),
  deleteItem: jest.fn(),
  releaseItem: jest.fn(),
  requestItemWithLock: jest.fn(),
}));

const stableViewer = { id: 'viewer-1' };

describe('DonationDetailScreen — placeholders acessiveis de foto', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({ user: stableViewer });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'viewer-1', is_admin: false });
  });

  it('exibe placeholder "Item sem foto" quando image_url esta ausente', async () => {
    (getDonationById as jest.Mock).mockResolvedValue({
      id: 'item-1',
      title: 'Cesta Básica',
      category: 'Alimentos',
      status: 'available',
      image_url: null,
      user_id: 'donor-1',
      donor: { name: 'Doador Teste' },
    });

    const { getByText } = render(<DonationDetailScreen />);

    await waitFor(() => {
      expect(getByText('Item sem foto')).toBeTruthy();
    });
    expect(getByText('O doador cadastrou este item sem imagem.')).toBeTruthy();
  });

  it('exibe placeholder "Foto indisponível" quando o carregamento da imagem falha', async () => {
    (getDonationById as jest.Mock).mockResolvedValue({
      id: 'item-1',
      title: 'Cadeira de Rodas',
      category: 'Saúde',
      status: 'available',
      image_url: 'https://placeholder.supabase.co/storage/v1/object/public/items/quebrada.jpg',
      user_id: 'donor-1',
      donor: { name: 'Doador Teste' },
    });

    const { getByLabelText, getByText } = render(<DonationDetailScreen />);

    const image = await waitFor(() => getByLabelText('Foto do item Cadeira de Rodas'));
    fireEvent(image, 'error');

    await waitFor(() => {
      expect(getByText('Foto indisponível')).toBeTruthy();
    });
    expect(getByText('Não foi possível carregar a imagem deste item.')).toBeTruthy();
  });
});
