import { Alert, Platform } from 'react-native';

export interface ConfirmActionOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

/**
 * Exibe diálogo de confirmação compatível com Web (PWA) e Mobile (iOS/Android).
 * No react-native-web, Alert.alert com botões é no-op e nunca dispara onPress.
 */
export function confirmAction({
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  destructive = false,
}: ConfirmActionOptions): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const promptText = message ? `${title}\n\n${message}` : title;
      return Promise.resolve(window.confirm(promptText));
    }
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirmText,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Exibe aviso simples compatível com Web (PWA) e Mobile (iOS/Android).
 */
export function showNotice(title: string, message?: string, onConfirm?: () => void): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    onConfirm?.();
    return;
  }

  if (onConfirm) {
    Alert.alert(title, message, [{ text: 'OK', onPress: onConfirm }]);
  } else {
    Alert.alert(title, message);
  }
}
