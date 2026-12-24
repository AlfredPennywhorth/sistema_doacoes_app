// Avisos push neste aparelho (somente web/PWA).
//
// A permissão só é pedida a partir do toque da pessoa no botão de ativar —
// nunca ao abrir o aplicativo. No iPhone, o push só existe com o aplicativo
// adicionado à tela inicial (iOS 16.4+); fora disso, a tela orienta a
// instalar em vez de pedir uma permissão que o Safari nem oferece.
//
// A assinatura (endpoint + chaves) é dado do aparelho: fica na tabela
// push_subscriptions, visível só ao dono (RLS), e é apagada ao desativar
// aqui ou ao excluir a conta. A chave pública VAPID vem da variável
// EXPO_PUBLIC_VAPID_PUBLIC_KEY (pública por natureza; a privada fica só
// como segredo da Edge Function). Sem a variável, o recurso se declara
// não configurado e o botão não aparece como ativável.
import { Platform } from 'react-native';
import { supabase } from '../config/supabase';

export type PushState =
  | 'unsupported' // navegador/plataforma sem Web Push
  | 'ios-install-required' // iPhone/iPad fora da tela inicial
  | 'not-configured' // sem chave pública VAPID no build
  | 'denied' // permissão negada nas configurações do aparelho/navegador
  | 'default' // ainda não pediu permissão
  | 'granted-unsubscribed' // permissão dada, sem assinatura neste aparelho
  | 'granted-subscribed'; // avisos ativos neste aparelho

export type PushEnvironment = {
  isWeb: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission | 'unsupported';
  isIOS: boolean;
  isStandalone: boolean;
  hasSubscription: boolean;
  // A assinatura do navegador está registrada para o usuário atual?
  // Em aparelho compartilhado, ela pode ser de outra conta que entrou
  // antes: nesse caso os avisos iriam para os pedidos da outra pessoa.
  subscriptionRegisteredForCurrentUser: boolean;
  configured: boolean;
};

/** Decisão pura de estado, testável sem navegador. */
export function resolvePushState(env: PushEnvironment): PushState {
  if (!env.isWeb) return 'unsupported';
  if (env.isIOS && !env.isStandalone) return 'ios-install-required';
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) {
    return 'unsupported';
  }
  if (!env.configured) return 'not-configured';
  if (env.permission === 'denied') return 'denied';
  if (env.permission !== 'granted') return 'default';
  // Só é "ativado" se a assinatura deste aparelho estiver registrada
  // para o usuário atual; senão, oferece ativar explicitamente aqui
  // (a ativação reaproveita ou renova a assinatura na conta atual).
  return env.hasSubscription && env.subscriptionRegisteredForCurrentUser
    ? 'granted-subscribed'
    : 'granted-unsubscribed';
}

export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    .padEnd(Math.ceil(base64Url.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function vapidPublicKey(): string {
  return (process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();
}

function detectEnvironment(
  hasSubscription: boolean,
  subscriptionRegisteredForCurrentUser = false,
): PushEnvironment {
  const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
  const nav = isWeb ? (window.navigator as any) : null;
  const userAgent = nav?.userAgent ?? '';
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent) ||
    // iPad recente se apresenta como Mac com toque.
    (/Macintosh/i.test(userAgent) && (nav?.maxTouchPoints ?? 0) > 1);
  const isStandalone = isWeb && (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav?.standalone === true
  );
  return {
    isWeb,
    hasServiceWorker: isWeb && 'serviceWorker' in nav,
    hasPushManager: isWeb && 'PushManager' in window,
    hasNotification: isWeb && 'Notification' in window,
    permission: isWeb && 'Notification' in window ? Notification.permission : 'unsupported',
    isIOS,
    isStandalone,
    hasSubscription,
    subscriptionRegisteredForCurrentUser,
    configured: vapidPublicKey().length > 0,
  };
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  if (!registration?.pushManager) return null;
  return await registration.pushManager.getSubscription();
}

/**
 * Estado dos avisos neste aparelho para o usuário atual. Sem usuário
 * logado, nunca reporta "ativado": a assinatura do navegador pode ser
 * de outra conta. Com usuário, confere se o endpoint está registrado
 * para ele (o RLS só deixa ver as próprias linhas, então assinatura de
 * outra conta aparece como não registrada e a tela oferece ativar).
 */
export async function getPushState(userId?: string | null): Promise<PushState> {
  const subscription = await currentSubscription().catch(() => null);
  let registeredForCurrentUser = false;
  if (subscription && userId) {
    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('id')
      .eq('endpoint', subscription.endpoint)
      .eq('user_id', userId)
      .maybeSingle();
    registeredForCurrentUser = !error && data !== null;
  }
  return resolvePushState(
    detectEnvironment(subscription !== null, registeredForCurrentUser),
  );
}

async function saveSubscription(userId: string, subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) throw new Error('assinatura incompleta');

  const row = {
    user_id: userId,
    endpoint,
    p256dh,
    auth,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(row, { onConflict: 'endpoint' });
  if (!error) return;

  // Aparelho compartilhado: o endpoint pode estar preso à conta anterior e
  // o RLS impede assumir a linha dela. Cancela e assina de novo para gerar
  // um endpoint novo, já na conta atual.
  await subscription.unsubscribe().catch(() => false);
  const registration = await navigator.serviceWorker.ready;
  const renewed = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey()) as BufferSource,
  });
  const renewedJson = renewed.toJSON();
  const { error: retryError } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: renewedJson.endpoint ?? renewed.endpoint,
      p256dh: renewedJson.keys?.p256dh,
      auth: renewedJson.keys?.auth,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' },
  );
  if (retryError) throw retryError;
}

/**
 * Ativa os avisos neste aparelho. Chamar somente a partir do toque da
 * pessoa: é aqui que o navegador mostra o pedido de permissão.
 */
export async function enablePushNotifications(
  userId: string,
  knownState?: PushState,
): Promise<PushState> {
  // Sem await antes do pedido de permissão quando a tela já sabe o estado:
  // no Safari, o pedido precisa nascer direto do toque da pessoa.
  const before = knownState ?? await getPushState(userId);
  if (before === 'unsupported' || before === 'ios-install-required' || before === 'not-configured') {
    return before;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return resolvePushState(detectEnvironment(false));

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing ?? await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey()) as BufferSource,
  });
  await saveSubscription(userId, subscription);
  return 'granted-subscribed';
}

/** Desativa neste aparelho: apaga a assinatura no servidor e no navegador. */
export async function disablePushNotifications(userId?: string | null): Promise<PushState> {
  const subscription = await currentSubscription().catch(() => null);
  if (subscription) {
    await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', subscription.endpoint);
    await subscription.unsubscribe().catch(() => false);
  }
  return await getPushState(userId);
}
