import { Alert, Platform } from 'react-native';
import {
  confirmAction,
  registerDialogHandler,
  showNotice,
} from '../src/utils/dialog';

describe('dialog helper (Web & Native)', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    registerDialogHandler(null);
    jest.restoreAllMocks();
  });

  it('usa o modal do aplicativo no Web, sem window.confirm', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const handler = jest.fn().mockResolvedValue(true);
    registerDialogHandler(handler);

    const confirmed = await confirmAction({
      title: 'Excluir Item',
      message: 'Deseja realmente apagar este item permanentemente?',
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      destructive: true,
    });

    expect(confirmed).toBe(true);
    expect(handler).toHaveBeenCalledWith({
      title: 'Excluir Item',
      message: 'Deseja realmente apagar este item permanentemente?',
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      destructive: true,
      singleButton: false,
    });
  });

  it('retorna false quando o usuário cancela no modal do aplicativo', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    registerDialogHandler(jest.fn().mockResolvedValue(false));

    const confirmed = await confirmAction({
      title: 'Cancelar Reserva',
      message: 'Deseja realmente cancelar?',
    });

    expect(confirmed).toBe(false);
  });

  it('sem provedor montado, não aprova ação no Web em silêncio', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });

    const confirmed = await confirmAction({
      title: 'Excluir Item',
      message: 'Deseja realmente apagar?',
      destructive: true,
    });

    expect(confirmed).toBe(false);
  });

  it('usa Alert.alert no mobile quando não há provedor montado', async () => {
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

  it('showNotice usa o modal do aplicativo e executa callback ao fechar', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const handler = jest.fn().mockResolvedValue(true);
    registerDialogHandler(handler);
    const onConfirm = jest.fn();

    showNotice('Conta excluída', 'Operação concluída.', onConfirm);
    await Promise.resolve();
    await Promise.resolve();

    expect(handler).toHaveBeenCalledWith({
      title: 'Conta excluída',
      message: 'Operação concluída.',
      confirmText: 'OK',
      cancelText: 'Cancelar',
      destructive: false,
      singleButton: true,
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
