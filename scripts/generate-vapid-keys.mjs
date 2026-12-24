#!/usr/bin/env node
// Gera o par de chaves VAPID dos avisos push. Rodar UMA vez, no computador
// do responsável, e guardar assim:
//   - VAPID_PUBLIC_KEY:  variável EXPO_PUBLIC_VAPID_PUBLIC_KEY na Cloudflare
//                        Pages e segredo VAPID_PUBLIC_KEY no Supabase.
//   - VAPID_PRIVATE_KEY: SOMENTE segredo VAPID_PRIVATE_KEY da Edge Function
//                        no Supabase. Nunca no repositório, nunca no chat.
// Trocar o par depois invalida as assinaturas já feitas nos aparelhos
// (cada pessoa precisaria ativar os avisos de novo).
import { generateKeyPairSync } from 'node:crypto';

if (process.argv.includes('--help')) {
  console.log('Uso: node scripts/generate-vapid-keys.mjs');
  console.log('Imprime um par VAPID novo. Guarde a privada só no painel do Supabase.');
  process.exit(0);
}

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const publicJwk = publicKey.export({ format: 'jwk' });
const privateJwk = privateKey.export({ format: 'jwk' });

const x = Buffer.from(publicJwk.x, 'base64url');
const y = Buffer.from(publicJwk.y, 'base64url');
const publicRaw = Buffer.concat([Buffer.from([0x04]), x, y]);

console.log(`VAPID_PUBLIC_KEY=${publicRaw.toString('base64url')}`);
console.log(`VAPID_PRIVATE_KEY=${privateJwk.d}`);
console.log('');
console.log('A chave privada vai direto para o segredo da Edge Function no Supabase.');
console.log('Não cole a chave privada no chat nem em arquivo do repositório.');
