import { Alert, Platform } from 'react-native';

export interface ConfirmActionOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

export interface DialogRequest extends Required<ConfirmActionOptions> {
  /** Avisos simples mostram só o botão de confirmação (OK). */
  singleButton: boolean;
}

export type DialogHandler = (request: DialogRequest) => Promise<boolean>;

let dialogHandler: DialogHandler | null = null;

/**
 * Registra o modal de confirmação do próprio aplicativo
 * (ConfirmDialogProvider, montado na raiz). Sem isso, a web dependia de
 * window.confirm, que pode ser bloqueado/suprimido em PWA e navegador
 * embutido — o clique então não produzia diálogo nem feedback.
 */
export function registerDialogHandler(handler: DialogHandler | null): void {
  dialogHandler = handler;
}

function normalize(
  options: ConfirmActionOptions,
  singleButton: boolean,
): DialogRequest {
  return {
    title: options.title,
    message: options.message,
    confirmText: options.confirmText ?? 'Confirmar',
    cancelText: options.cancelText ?? 'Cancelar',
    destructive: options.destructive ?? false,
    singleButton,
  };
}

/**
 * Exibe diálogo de confirmação dentro do aplicativo, igual na Web (PWA)
 * e no Mobile (iOS/Android). No react-native-web, Alert.alert com botões
 * é no-op e nunca dispara onPress; window.confirm pode ser suprimido.
 */
export function confirmAction(
  options: ConfirmActionOptions,
): Promise<boolean> {
  const request = normalize(options, false);

  if (dialogHandler) {
    return dialogHandler(request);
  }

  if (Platform.OS === 'web') {
    // Sem o provedor montado não há como confirmar com segurança;
    // nunca aprovar uma ação destrutiva em silêncio.
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    Alert.alert(
      request.title,
      request.message,
      [
        {
          text: request.cancelText,
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: request.confirmText,
          style: request.destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Exibe aviso simples dentro do aplicativo, igual na Web (PWA) e no
 * Mobile (iOS/Android), executando onConfirm ao fechar.
 */
export function showNotice(
  title: string,
  message?: string,
  onConfirm?: () => void,
): void {
  const request = normalize(
    { title, message: message ?? '', confirmText: 'OK' },
    true,
  );

  if (dialogHandler) {
    void dialogHandler(request).then(() => onConfirm?.());
    return;
  }

  if (Platform.OS === 'web') {
    onConfirm?.();
    return;
  }

  if (onConfirm) {
    Alert.alert(title, message, [{ text: 'OK', onPress: onConfirm }]);
  } else {
    Alert.alert(title, message);
  }
}
