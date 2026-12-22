import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import {
  registerDialogHandler,
  type DialogRequest,
} from '@/utils/dialog';

interface PendingDialog {
  request: DialogRequest;
  resolve: (confirmed: boolean) => void;
}

/**
 * Modal de confirmação/aviso do próprio aplicativo, montado uma única vez
 * na raiz. Substitui window.confirm/window.alert na web (que podem ser
 * bloqueados em PWA e navegador embutido, fazendo o clique não produzir
 * nada) e mantém o mesmo visual no nativo.
 */
export function ConfirmDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [current, setCurrent] = useState<PendingDialog | null>(null);
  const queueRef = useRef<PendingDialog[]>([]);
  const currentRef = useRef<PendingDialog | null>(null);

  const showNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    currentRef.current = next;
    setCurrent(next);
  }, []);

  useEffect(() => {
    registerDialogHandler(
      (request) =>
        new Promise<boolean>((resolve) => {
          queueRef.current.push({ request, resolve });
          if (!currentRef.current) {
            showNext();
          }
        }),
    );

    return () => {
      registerDialogHandler(null);
      currentRef.current?.resolve(false);
      queueRef.current.forEach((pending) => pending.resolve(false));
      queueRef.current = [];
      currentRef.current = null;
    };
  }, [showNext]);

  const answer = useCallback(
    (confirmed: boolean) => {
      const pending = currentRef.current;
      if (!pending) return;
      currentRef.current = null;
      setCurrent(null);
      pending.resolve(confirmed);
      showNext();
    },
    [showNext],
  );

  const request = current?.request;

  return (
    <>
      {children}
      <Modal
        visible={Boolean(request)}
        transparent
        animationType="fade"
        onRequestClose={() => answer(false)}
      >
        <View style={styles.overlay}>
          {request && (
            <View
              style={styles.card}
              accessibilityRole="alert"
              accessibilityLabel={request.title}
            >
              <Text style={styles.title}>{request.title}</Text>
              {request.message ? (
                <Text style={styles.message}>{request.message}</Text>
              ) : null}
              <View style={styles.buttons}>
                {!request.singleButton && (
                  <TouchableOpacity
                    style={[styles.button, styles.cancelButton]}
                    onPress={() => answer(false)}
                    accessibilityRole="button"
                    accessibilityLabel={request.cancelText}
                  >
                    <Text style={styles.cancelButtonText}>
                      {request.cancelText}
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.button,
                    request.destructive
                      ? styles.destructiveButton
                      : styles.confirmButton,
                  ]}
                  onPress={() => answer(true)}
                  accessibilityRole="button"
                  accessibilityLabel={request.confirmText}
                >
                  <Text style={styles.confirmButtonText}>
                    {request.confirmText}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#003366',
    marginBottom: 12,
  },
  message: {
    fontSize: 15,
    lineHeight: 22,
    color: '#475569',
    marginBottom: 24,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  button: {
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minWidth: 110,
    alignItems: 'center',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#334155',
  },
  confirmButton: {
    backgroundColor: '#003366',
  },
  destructiveButton: {
    backgroundColor: '#dc2626',
  },
  confirmButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
});
