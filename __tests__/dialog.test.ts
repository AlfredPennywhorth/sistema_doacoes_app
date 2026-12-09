import { Alert, Platform } from 'react-native';
import { confirmAction, showNotice } from '../src/utils/dialog';

describe('dialog helper (Web & Native)', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    jest.restoreAllMocks();
  });

  it('usa window.confirm no Web para confirmar ações destrutivas', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const confirmMock = jest.fn().mockReturnValue(true);
    (globalThis as any).window = { confirm: confirmMock };

    const confirmed = await confirmAction({
      title: 'Sair',
      message: 'Deseja encerrar sua sessão?',
      confirmText: 'Sair',
      destructive: true,
    });

    expect(confirmed).toBe(true);
    expect(confirmMock).toHaveBeenCalledWith('Sair\n\nDeseja encerrar sua sessão?');
  });

  it('retorna false no Web quando o usuário cancela window.confirm', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const confirmMock = jest.fn().mockReturnValue(false);
    (globalThis as any).window = { confirm: confirmMock };

    const confirmed = await confirmAction({
      title: 'Cancelar Reserva',
      message: 'Deseja realmente cancelar?',
    });

    expect(confirmed).toBe(false);
  });

  it('usa Alert.alert no mobile para confirmAction', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.[1]?.onPress?.();
    });

    const confirmed = await confirmAction({
      title: 'Cancelar Reserva',
      message: 'Deseja cancelar?',
      confirmText: 'Sim',
      cancelText: 'Não',
    });

    expect(alertSpy).toHaveBeenCalled();
    expect(confirmed).toBe(true);
  });

  it('usa window.alert e executa callback em showNotice no Web', () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const alertMock = jest.fn();
    const onConfirm = jest.fn();
    (globalThis as any).window = { alert: alertMock };

    showNotice('Conta excluída', 'Operação concluída.', onConfirm);

    expect(alertMock).toHaveBeenCalledWith('Conta excluída\n\nOperação concluída.');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
