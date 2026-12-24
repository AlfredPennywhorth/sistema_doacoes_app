// pushNotifications importa o cliente Supabase; nos testes da lógica pura
// ele é mockado, como nos demais testes do repositório.
jest.mock('../src/config/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

import {
  resolvePushState,
  urlBase64ToUint8Array,
} from '../src/utils/pushNotifications';
import type { PushEnvironment } from '../src/utils/pushNotifications';

const baseEnv: PushEnvironment = {
  isWeb: true,
  hasServiceWorker: true,
  hasPushManager: true,
  hasNotification: true,
  permission: 'default',
  isIOS: false,
  isStandalone: true,
  hasSubscription: false,
  subscriptionRegisteredForCurrentUser: false,
  configured: true,
};

describe('resolvePushState', () => {
  it('fora da web não oferece push', () => {
    expect(resolvePushState({ ...baseEnv, isWeb: false })).toBe('unsupported');
  });

  it('iPhone fora da tela inicial pede instalação antes da permissão', () => {
    expect(resolvePushState({ ...baseEnv, isIOS: true, isStandalone: false }))
      .toBe('ios-install-required');
    expect(resolvePushState({ ...baseEnv, isIOS: true, isStandalone: true }))
      .toBe('default');
  });

  it('sem suporte do navegador ou sem chave configurada não ativa', () => {
    expect(resolvePushState({ ...baseEnv, hasPushManager: false })).toBe('unsupported');
    expect(resolvePushState({ ...baseEnv, configured: false })).toBe('not-configured');
  });

  it('distingue negado, pendente, permitido sem assinatura e ativo', () => {
    expect(resolvePushState({ ...baseEnv, permission: 'denied' })).toBe('denied');
    expect(resolvePushState({ ...baseEnv, permission: 'default' })).toBe('default');
    expect(resolvePushState({ ...baseEnv, permission: 'granted' }))
      .toBe('granted-unsubscribed');
    expect(resolvePushState({
      ...baseEnv,
      permission: 'granted',
      hasSubscription: true,
      subscriptionRegisteredForCurrentUser: true,
    })).toBe('granted-subscribed');
  });

  it('assinatura de outra conta no mesmo aparelho não conta como ativado', () => {
    // Troca de conta: o navegador tem assinatura, mas registrada para
    // outra pessoa. A tela deve oferecer ativar explicitamente aqui,
    // em vez de mostrar "ativados" com avisos indo para a outra conta.
    expect(resolvePushState({
      ...baseEnv,
      permission: 'granted',
      hasSubscription: true,
      subscriptionRegisteredForCurrentUser: false,
    })).toBe('granted-unsubscribed');
  });
});

describe('urlBase64ToUint8Array', () => {
  it('decodifica base64url sem padding (formato da chave VAPID)', () => {
    // 0x04 seguido de 64 bytes zero = ponto não comprimido fictício de 65 bytes.
    const fakeKey = 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const bytes = urlBase64ToUint8Array(fakeKey);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(0x04);
  });
});
