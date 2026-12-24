// Envio de Web Push (RFC 8030 + RFC 8291 + RFC 8292) só com WebCrypto,
// sem dependência externa.
//
// Por que não uma biblioteca pronta:
// - `npm:web-push` é feita para Node (módulos `crypto`/`https`) e no
//   Deno/Supabase roda sobre emulação de Node, que já quebrou o envio
//   mais de uma vez (assinatura VAPID e descriptografia no Chrome).
// - `jsr:@negrel/webpush` é nativa de Deno, mas o próprio autor avisa que
//   não passou por revisão criptográfica e há relato de falha de
//   assinatura no runtime de Edge Functions do Supabase.
// Aqui são só primitivas do SubtleCrypto (ECDH P-256, HKDF-SHA-256,
// AES-128-GCM, ECDSA ES256) e a criptografia é conferida byte a byte
// contra o vetor oficial do Apêndice A da RFC 8291 em
// __tests__/webpush-encryption.test.ts. Se um dia trocar por biblioteca,
// esse teste continua valendo como contrato.
//
// A chave privada VAPID nunca fica no repositório: vem do segredo
// VAPID_PRIVATE_KEY da Edge Function (base64url do escalar de 32 bytes).
// A pública é o ponto não comprimido de 65 bytes, também em base64url.

const encoder = new TextEncoder();

export function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function hkdf(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

async function importEcdhPrivateKey(
  privateScalarB64: string,
  publicKeyRaw: Uint8Array,
): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: bytesToBase64Url(publicKeyRaw.slice(1, 33)),
      y: bytesToBase64Url(publicKeyRaw.slice(33, 65)),
      d: privateScalarB64,
    },
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );
}

export type EncryptOptions = {
  /** Chave pública da assinatura do aparelho (p256dh), base64url, 65 bytes. */
  uaPublicKeyB64: string;
  /** Segredo de autenticação da assinatura (auth), base64url, 16 bytes. */
  authSecretB64: string;
  plaintext: string;
  /** Só para teste (vetor da RFC): par efêmero e salt fixos. */
  senderPrivateKeyB64?: string;
  senderPublicKeyB64?: string;
  saltB64?: string;
};

/**
 * Corpo cifrado `aes128gcm` (RFC 8188 + RFC 8291), registro único:
 * salt(16) || rs(4, big-endian) || idlen(1) || chave pública efêmera(65)
 * || AES-128-GCM(texto || 0x02).
 */
export async function encryptPushPayload(options: EncryptOptions): Promise<Uint8Array> {
  const uaPublic = base64UrlToBytes(options.uaPublicKeyB64);
  const authSecret = base64UrlToBytes(options.authSecretB64);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("chave pública da assinatura inválida");
  }
  if (authSecret.length !== 16) throw new Error("segredo de autenticação inválido");

  let senderPrivate: CryptoKey;
  let senderPublic: Uint8Array;
  if (options.senderPrivateKeyB64 && options.senderPublicKeyB64) {
    senderPublic = base64UrlToBytes(options.senderPublicKeyB64);
    senderPrivate = await importEcdhPrivateKey(options.senderPrivateKeyB64, senderPublic);
  } else {
    const pair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"],
    ) as CryptoKeyPair;
    senderPrivate = pair.privateKey;
    senderPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  }

  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, senderPrivate, 256),
  );

  const keyInfo = concatBytes(encoder.encode("WebPush: info"), new Uint8Array([0]), uaPublic, senderPublic);
  const ikm = await hkdf(ecdhSecret, authSecret, keyInfo, 32);

  const salt = options.saltB64
    ? base64UrlToBytes(options.saltB64)
    : crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(
    ikm,
    salt,
    concatBytes(encoder.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])),
    16,
  );
  const nonce = await hkdf(
    ikm,
    salt,
    concatBytes(encoder.encode("Content-Encoding: nonce"), new Uint8Array([0])),
    12,
  );

  const aesKey = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, [
    "encrypt",
  ]);
  const record = concatBytes(encoder.encode(options.plaintext), new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce as BufferSource, tagLength: 128 },
      aesKey,
      record as BufferSource,
    ),
  );

  const header = new Uint8Array(16 + 4 + 1 + 65);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = 65;
  header.set(senderPublic, 21);
  return concatBytes(header, ciphertext);
}

export type VapidKeys = {
  publicKeyB64: string;
  privateKeyB64: string;
  /** Ex.: "mailto:contato@exemplo.org" — contato do responsável pelo envio. */
  subject: string;
};

/** JWT ES256 do VAPID (RFC 8292) para a origem do endpoint. */
export async function createVapidJwt(
  endpoint: string,
  vapid: VapidKeys,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const audience = new URL(endpoint).origin;
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({
    aud: audience,
    exp: nowSeconds + 12 * 60 * 60,
    sub: vapid.subject,
  })));
  const signingInput = `${header}.${payload}`;

  const publicRaw = base64UrlToBytes(vapid.publicKeyB64);
  if (publicRaw.length !== 65 || publicRaw[0] !== 0x04) {
    throw new Error("chave pública VAPID inválida");
  }
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: bytesToBase64Url(publicRaw.slice(1, 33)),
      y: bytesToBase64Url(publicRaw.slice(33, 65)),
      d: vapid.privateKeyB64,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      privateKey,
      encoder.encode(signingInput) as BufferSource,
    ),
  );
  return `${signingInput}.${bytesToBase64Url(signature)}`;
}

// O endpoint é gravado pelo próprio usuário (RLS), mas sem esta lista uma
// assinatura forjada faria a Edge Function chamar qualquer host (SSRF).
// Só os serviços de push dos navegadores entram.
const ALLOWED_PUSH_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
];
const ALLOWED_PUSH_SUFFIXES = [".push.apple.com", ".notify.windows.com"];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  return ALLOWED_PUSH_HOSTS.includes(url.hostname) ||
    ALLOWED_PUSH_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix));
}

export type PushSubscriptionRecord = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type SendResult = { ok: boolean; status: number; gone: boolean };

/**
 * Envia uma notificação. `gone` (404/410) significa assinatura expirada:
 * quem chama deve apagá-la. Nunca registra endpoint nem conteúdo em log.
 */
export async function sendWebPush(
  subscription: PushSubscriptionRecord,
  payload: string,
  vapid: VapidKeys,
  fetchFn: typeof fetch = fetch,
): Promise<SendResult> {
  if (!isAllowedPushEndpoint(subscription.endpoint)) {
    return { ok: false, status: 0, gone: true };
  }
  const body = await encryptPushPayload({
    uaPublicKeyB64: subscription.p256dh,
    authSecretB64: subscription.auth,
    plaintext: payload,
  });
  const jwt = await createVapidJwt(subscription.endpoint, vapid);
  const response = await fetchFn(subscription.endpoint, {
    method: "POST",
    headers: {
      "Authorization": `vapid t=${jwt}, k=${vapid.publicKeyB64}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      "TTL": "86400",
      "Urgency": "normal",
    },
    body: body as BodyInit,
  });
  return {
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    gone: response.status === 404 || response.status === 410,
  };
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

/**
 * Conteúdo da notificação. Sem endereço, telefone ou nome de pessoas:
 * só o título do item e o do pedido, que já são visíveis no aplicativo.
 */
export function buildPushPayload(
  donation: { id: string; title: string },
  requestTitles: string[],
): string {
  const pedidos = requestTitles.map((title) => truncate(title, 60)).join(", ");
  return JSON.stringify({
    title: "Doação que pode atender você",
    body: truncate(
      `Apareceu "${truncate(donation.title, 80)}", que pode atender ao seu pedido: ${pedidos}. Quem reservar primeiro fica com o item.`,
      220,
    ),
    url: `/donate/${donation.id}`,
    tag: `doacao-${donation.id}`,
  });
}
