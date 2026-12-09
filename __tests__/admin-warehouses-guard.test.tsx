import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import AdminWarehouses from '../src/app/admin/warehouses';
import { useAuth } from '../src/hooks/useAuth';
import { createWarehouse, getProfile, getWarehouses, updateWarehouse } from '../src/services/databaseService';
import { geocodePublicWarehouse } from '../src/utils/warehouseGeocoding';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('../src/hooks/useAuth', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../src/services/databaseService', () => ({
  getProfile: jest.fn(),
  getWarehouses: jest.fn(),
  createWarehouse: jest.fn(),
  updateWarehouse: jest.fn(),
}));

jest.mock('../src/utils/warehouseGeocoding', () => ({
  geocodePublicWarehouse: jest.fn(),
}));

describe('AdminWarehouses — guarda de administrador e gate de geocodificacao', () => {
  const originalSaveFlag = process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE = 'false';
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE = originalSaveFlag;
  });

  it('bloqueia acesso quando nao ha usuario autenticado e nao consulta galpoes', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: null, loading: false });

    const { getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByText('Acesso restrito a administradores')).toBeTruthy();
    });
    expect(getProfile).not.toHaveBeenCalled();
    expect(getWarehouses).not.toHaveBeenCalled();
    expect(createWarehouse).not.toHaveBeenCalled();
    expect(updateWarehouse).not.toHaveBeenCalled();
  });

  it('bloqueia acesso quando usuario autenticado nao e administrador', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-regular' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-regular', is_admin: false });

    const { getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByText('Acesso restrito a administradores')).toBeTruthy();
    });
    expect(getProfile).toHaveBeenCalledWith('user-regular');
    expect(getWarehouses).not.toHaveBeenCalled();
  });

  it('permite carregar galpoes apenas quando profile.is_admin e verdadeiro', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([
      { id: 'wh-1', name: 'Almoxarifado Central', address: 'Rua Institucional, 100', is_active: true },
    ]);

    const { getByText, queryByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByText('Almoxarifado Central')).toBeTruthy();
    });
    expect(queryByText('Acesso restrito a administradores')).toBeNull();
    expect(getWarehouses).toHaveBeenCalledWith(true);
  });

  it('impede gravacao de coordenadas quando EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE e false', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([]);
    (geocodePublicWarehouse as jest.Mock).mockResolvedValue([
      { label: 'Av. Institucional, 200 — São Paulo', latitude: -23.55052, longitude: -46.633308 },
    ]);

    const { getByLabelText, getByPlaceholderText, getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByLabelText('Adicionar novo galpão')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Adicionar novo galpão'));
    fireEvent.changeText(getByPlaceholderText('Ex: Almoxarifado Central'), 'Galpão Leste');
    fireEvent.changeText(
      getByPlaceholderText('Rua, número, bairro...'),
      'Av. Institucional, 200, Centro, São Paulo'
    );

    fireEvent.press(getByText('Buscar posição pelo endereço'));

    await waitFor(() => {
      expect(getByText('Av. Institucional, 200 — São Paulo')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Selecionar localização Av. Institucional, 200 — São Paulo'));
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(
        getByText('Gravação de coordenadas bloqueada até a aprovação do backup completo do Supabase.')
      ).toBeTruthy();
    });
    expect(createWarehouse).not.toHaveBeenCalled();
    expect(updateWarehouse).not.toHaveBeenCalled();
  });

  it('salva galpao sem enviar latitude/longitude quando nenhuma coordenada foi selecionada', async () => {
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([]);
    (createWarehouse as jest.Mock).mockResolvedValue({ success: true });

    const { getByLabelText, getByPlaceholderText, getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByLabelText('Adicionar novo galpão')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Adicionar novo galpão'));
    fireEvent.changeText(getByPlaceholderText('Ex: Almoxarifado Central'), 'Galpão Norte');
    fireEvent.changeText(getByPlaceholderText('Rua, número, bairro...'), 'Rua Pública, 50');
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(createWarehouse).toHaveBeenCalledWith({
        name: 'Galpão Norte',
        address: 'Rua Pública, 50',
        is_active: true,
      });
    });
    const payload = (createWarehouse as jest.Mock).mock.calls[0][0];
    expect(payload).not.toHaveProperty('latitude');
    expect(payload).not.toHaveProperty('longitude');
  });

  it('salva coordenadas quando o bloqueio de homologacao nao esta ativo (padrao producao)', async () => {
    delete process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE;
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([]);
    (createWarehouse as jest.Mock).mockResolvedValue({ success: true });
    (geocodePublicWarehouse as jest.Mock).mockResolvedValue([
      { label: 'Rua Rui Martins, 350 — São Paulo', latitude: -23.5567, longitude: -46.5972 },
    ]);

    const { getByLabelText, getByPlaceholderText, getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByLabelText('Adicionar novo galpão')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Adicionar novo galpão'));
    fireEvent.changeText(getByPlaceholderText('Ex: Almoxarifado Central'), 'Galpão Mooca');
    fireEvent.changeText(
      getByPlaceholderText('Rua, número, bairro...'),
      'Rua Rui Martins, 350, Alto da Mooca'
    );

    fireEvent.press(getByText('Buscar posição pelo endereço'));

    await waitFor(() => {
      expect(getByText('Rua Rui Martins, 350 — São Paulo')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Selecionar localização Rua Rui Martins, 350 — São Paulo'));
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(createWarehouse).toHaveBeenCalledWith({
        name: 'Galpão Mooca',
        address: 'Rua Rui Martins, 350, Alto da Mooca',
        is_active: true,
        latitude: -23.5567,
        longitude: -46.5972,
      });
    });
  });

  it('permite colar latitude e longitude manualmente do Google Maps ao salvar galpao', async () => {
    delete process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE;
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([]);
    (createWarehouse as jest.Mock).mockResolvedValue({ success: true });

    const { getByLabelText, getByPlaceholderText, getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByLabelText('Adicionar novo galpão')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Adicionar novo galpão'));
    fireEvent.changeText(getByPlaceholderText('Ex: Almoxarifado Central'), 'Galpão Mooca');
    fireEvent.changeText(
      getByPlaceholderText('Rua, número, bairro...'),
      'Rua Rui Martins, 350, Alto da Mooca'
    );
    fireEvent.changeText(getByPlaceholderText('Ex: -23.5612'), '-23.5567, -46.5972');
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(createWarehouse).toHaveBeenCalledWith({
        name: 'Galpão Mooca',
        address: 'Rua Rui Martins, 350, Alto da Mooca',
        is_active: true,
        latitude: -23.5567,
        longitude: -46.5972,
      });
    });
  });

  it('nao divide latitude com virgula decimal em par lat/lng', async () => {
    delete process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE;
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([]);
    (createWarehouse as jest.Mock).mockResolvedValue({ success: true });

    const { getByLabelText, getByPlaceholderText, getByText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByLabelText('Adicionar novo galpão')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Adicionar novo galpão'));
    fireEvent.changeText(getByPlaceholderText('Ex: Almoxarifado Central'), 'Galpão Sul');
    fireEvent.changeText(getByPlaceholderText('Rua, número, bairro...'), 'Av. Sul, 100, Santo Amaro');
    fireEvent.changeText(getByPlaceholderText('Ex: -23.5612'), '-23,5');
    fireEvent.changeText(getByPlaceholderText('Ex: -46.5973'), '-46,7');
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(createWarehouse).toHaveBeenCalledWith({
        name: 'Galpão Sul',
        address: 'Av. Sul, 100, Santo Amaro',
        is_active: true,
        latitude: -23.5,
        longitude: -46.7,
      });
    });
  });

  it('permite editar apenas o nome de galpao com coordenadas quando o bloqueio de coordenadas esta ativo', async () => {
    process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE = 'false';
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([
      {
        id: 'wh-1',
        name: 'Galpão Antigo',
        address: 'Rua Rui Martins, 350, Mooca',
        latitude: -23.5567,
        longitude: -46.5972,
        is_active: true,
      },
    ]);
    (updateWarehouse as jest.Mock).mockResolvedValue({ success: true });

    const { getByLabelText, getByText, getByPlaceholderText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByText('Galpão Antigo')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Editar Galpão Antigo'));

    fireEvent.changeText(getByPlaceholderText('Ex: Almoxarifado Central'), 'Galpão Renomeado');
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(updateWarehouse).toHaveBeenCalledWith('wh-1', {
        name: 'Galpão Renomeado',
        address: 'Rua Rui Martins, 350, Mooca',
      });
    });
  });

  it('exige novas coordenadas ao alterar o endereco de galpao que ja possuia localizacao', async () => {
    delete process.env.EXPO_PUBLIC_ENABLE_WAREHOUSE_GEOCODING_SAVE;
    (useAuth as jest.Mock).mockReturnValue({ user: { id: 'user-admin' }, loading: false });
    (getProfile as jest.Mock).mockResolvedValue({ id: 'user-admin', is_admin: true });
    (getWarehouses as jest.Mock).mockResolvedValue([
      {
        id: 'wh-1',
        name: 'Galpão Mooca',
        address: 'Rua Rui Martins, 350, Mooca',
        latitude: -23.5567,
        longitude: -46.5972,
        is_active: true,
      },
    ]);

    const { getByLabelText, getByText, getByPlaceholderText } = render(<AdminWarehouses />);

    await waitFor(() => {
      expect(getByText('Galpão Mooca')).toBeTruthy();
    });

    fireEvent.press(getByLabelText('Editar Galpão Mooca'));

    fireEvent.changeText(getByPlaceholderText('Rua, número, bairro...'), 'Rua Nova, 999, Tatuapé');
    fireEvent.press(getByText('Salvar'));

    await waitFor(() => {
      expect(
        getByText('O endereço mudou. Pesquise ou informe as novas coordenadas antes de salvar, para não manter coordenadas antigas.')
      ).toBeTruthy();
    });
    expect(updateWarehouse).not.toHaveBeenCalled();
  });
});
