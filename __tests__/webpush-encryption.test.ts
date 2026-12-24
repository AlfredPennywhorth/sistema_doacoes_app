import {
  base64UrlToBytes,
  buildPushPayload,
  bytesToBase64Url,
  encryptPushPayload,
  isAllowedPushEndpoint,
} from '../supabase/functions/notify-matching-requests/webpush';

// Vetor oficial da RFC 8291, seção 5 e Apêndice A. Se a criptografia
// própria divergir um byte, este teste quebra antes de chegar ao aparelho.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  authSecret: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPublic:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcx' +
    'aOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  senderPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  senderPublic:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIg' +
    'Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  expectedBody:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

describe('encryptPushPayload (RFC 8291)', () => {
  it('reproduz o corpo cifrado do exemplo oficial, byte a byte', async () => {
    const body = await encryptPushPayload({
      uaPublicKeyB64: RFC.uaPublic,
      authSecretB64: RFC.authSecret,
      plaintext: RFC.plaintext,
      senderPrivateKeyB64: RFC.senderPrivate,
      senderPublicKeyB64: RFC.senderPublic,
      saltB64: RFC.salt,
    });
    expect(bytesToBase64Url(body)).toBe(RFC.expectedBody);
  });

  it('rejeita chave/segredo de assinatura com tamanho errado', async () => {
    await expect(encryptPushPayload({
      uaPublicKeyB64: 'AAAA',
      authSecretB64: RFC.authSecret,
      plaintext: 'oi',
    })).rejects.toThrow();
    await expect(encryptPushPayload({
      uaPublicKeyB64: RFC.uaPublic,
      authSecretB64: 'AAAA',
      plaintext: 'oi',
    })).rejects.toThrow();
  });
});

describe('isAllowedPushEndpoint', () => {
  it('aceita só os serviços de push dos navegadores, em https', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/exemplo')).toBe(true);
    expect(isAllowedPushEndpoint('https://web.push.apple.com/exemplo')).toBe(true);
    expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/exemplo')).toBe(true);
    expect(isAllowedPushEndpoint('https://exemplo.notify.windows.com/exemplo')).toBe(true);
  });

  it('recusa host qualquer, http e endereço interno (anti-SSRF)', () => {
    expect(isAllowedPushEndpoint('https://exemplo.com/push')).toBe(false);
    expect(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/exemplo')).toBe(false);
    expect(isAllowedPushEndpoint('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isAllowedPushEndpoint('não é url')).toBe(false);
  });
});

describe('buildPushPayload', () => {
  it('avisa sem endereço/telefone e com caminho do item', () => {
    const payload = JSON.parse(buildPushPayload(
      { id: 'item-1', title: 'Roupeiro 6 portas' },
      ['Guarda-roupas'],
    ));
    expect(payload.title).toContain('pode atender');
    expect(payload.body).toContain('Roupeiro 6 portas');
    expect(payload.body).toContain('Guarda-roupas');
    expect(payload.body).toContain('pode atender');
    expect(payload.url).toBe('/donate/item-1');
    expect(payload.tag).toBe('doacao-item-1');
  });

  it('base64url ida e volta preserva os bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base64UrlToBytes(bytesToBase64Url(bytes))).toEqual(bytes);
  });
});
