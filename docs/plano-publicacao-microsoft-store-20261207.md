# Plano de Publicação — Microsoft Store (Decisões Alinhadas)

**Data:** 07/12/2026  
**Branch base:** `master` (consolidada via PR #18 + PR #19 hotfix Codex Review)  
**Status:** Etapas 1, 2 e 3 (deploy) concluídas em 08/12/2026; PWABuilder auditado com **0 erros** — pronto para gerar o **MSIX (Etapa 4)** e submeter no **Partner Center (Etapa 5)**

---

## 1. Decisões Aprovadas

| Área | Decisão |
| --- | --- |
| **Gate de Segurança Supabase (P0)** | Bloqueador obrigatório antes da publicação na Store. |
| **Ambiente de validação P0** | Projeto Supabase separado (cloud) de teste/homologação via SQL Editor, com 100% PASS nas assertivas + backup de produção antes de aplicar em produção. |
| **URL HTTPS de produção** | `https://sistema-doacoes-app.pages.dev` (subdomínio padrão do Cloudflare Pages) como origem definitiva do PWA/MSIX. *(Nota: confirmar o nome exato do projeto e ativar o deploy de produção na Etapa 3.)* |
| **Promoção de código** | Abrir Pull Request `release/pwa-store-consolidation` → `master`, aguardar CI verde, fazer merge e acionar deploy de produção no Cloudflare Pages. |
| **Manifesto e Empacotamento MSIX** | Manter `public/manifest.json` enxuto como está e gerar pacote MSIX `1.0.0.0` no **PWABuilder** após deploy em produção. |
| **Identidade Microsoft Store** | Package ID: `AndrWilliamdeSouza.SistemadeDoaes` · Publisher ID: `CN=2B420EBA-3C60-4C37-9AB4-812AA425CA15` · Publisher display name: `André William de Souza` · Store ID: `9PDD6D61CVNX`. |
| **Certificação (Partner Center)** | Criar uma conta de teste dedicada (usuário comum, sem dados reais) no Supabase de produção para informar nas *Notes for certification*, acompanhada da política de privacidade pública (`https://sistema-doacoes-app.pages.dev/privacy`) e capturas de tela desktop. |
| **Visibilidade inicial na Store** | Publicar primeiro em modo **oculto (link direto / grupo de teste)**, instalar o app real pela Microsoft Store no Windows para validação e, só depois, tornar **Público**. |

---

## 2. Roteiro de Execução (Retomar da Etapa 1)

### Etapa 1 — Gates locais do repositório *(Concluída em 08/12/2026 via Codespaces)*
Na branch `release/pwa-store-consolidation`:
- [x] `npm run test -- --runInBand` (11/11 suites, 45/45 testes)
- [x] `npm run lint` (0 erros, 1 warning não-bloqueante) + `npx tsc --noEmit` (0 erros)
- [x] `npx expo-doctor` (18/18 checks)
- [x] `npm run build:pages` (inclui `verify:pwa` — aprovado)
- [x] Conferir ausência de `dist/404.html` e presença de `dist/index.html`, `dist/manifest.json`, `dist/service-worker.js`, `dist/_headers`, ícones `192/512/maskable` e `dist/fonts/MaterialIcons.ttf`.

### Etapa 2 — Migração de Segurança P0 no Supabase *(Concluída em 08/12/2026)*
- [x] Backup completo validado em Codespaces (`doacoes-pre-migracao-20261208.dump`, 417K, `Dump legivel: OK`, incluindo `auth.users`, `auth.identities`, `profiles`, `items`, `warehouses`, `item_requests`).
- [x] Diagnóstico somente-leitura executado em produção (`sistema_doacoes_app`, Postgres 17.6).
- [x] Migração `supabase/pending/20261105_secure_donations_draft.sql` aplicada em produção (`sistema_doacoes_app`) com **18/18 PASS** nas assertivas P0 (`total_fail: 0`), 11 itens / 10 perfis / 11 `item_pickup_details` preservados e 8 RPCs `SECURITY DEFINER` ativas.
- [x] RPC `cleanup_user_account_data` (`supabase/migrations/20260729_harden_delete_user_cleanup.sql`) criada em produção.
- [x] Edge Functions `delete-user` e `geocode-address` implantadas em produção (`uiszfmbmavofaecdwwxb`).

### Etapa 3 — PR para `master` e Deploy em Produção (Cloudflare Pages)
- [x] Abrir PR `release/pwa-store-consolidation` → `master` (#18) e validar CI verde no GitHub Actions.
  - *Auditoria de merge (08/12/2026):* `master` possui 5 commits antigos (jul–ago/2026) que geram conflito em 6 arquivos: `.env.production` (**manter deletado** por segurança), `eas.json`, `package.json`, `package-lock.json`, `src/app/(tabs)/list.tsx` e `src/app/auth/login.tsx` (**manter a versão de `release/pwa-store-consolidation`** em todos). Os arquivos `privacy.html` e `delete-account.html` da raiz de `master` não interferem no `dist/`.
- [x] Fazer merge para `master` (PR #18 + PR #19 hotfix Codex Review concluídos em 08/12/2026).
- [x] Conferir variáveis `EXPO_PUBLIC_*` de produção no projeto Cloudflare Pages `sistema-doacoes-app` (`EXPO_PUBLIC_ALLOW_GUEST_TEST_ACCESS=false`), reativar implantações automáticas em `master` e acionar o deploy de produção em `https://sistema-doacoes-app.pages.dev` (**Success** em `master 5933a1d`).
- [ ] Smoke test completo em Microsoft Edge (normal e anônimo): instalação PWA, login/logout, mapa MapLibre, Vitrine, Pedidos, reserva/retirada com duas contas, `/help`, `/privacy`, `/delete-account`, `/donate/<id>` e ausência de erros no console.

### Etapa 4 — Empacotamento MSIX `1.0.0.0` no PWABuilder
- [x] Auditar `https://sistema-doacoes-app.pages.dev` no PWABuilder (**0 erros críticos**, pronto para empacotamento).
- [ ] Preencher identidade reservada da Microsoft Store (`9PDD6D61CVNX`, Package ID, Publisher ID e Publisher display name) e versão `1.0.0.0`.
- [ ] Baixar e inspecionar o pacote MSIX gerado.

### Etapa 5 — Submissão no Microsoft Partner Center
- [x] Textos da loja (`pt-BR`), *Notes for certification* e checklists de screenshots/IARC preparados em `docs/kit-submissao-microsoft-store-20261208.md`.
- [ ] Criar conta de teste dedicada (não-admin, sem dados reais) no Supabase de produção.
- [ ] Capturar screenshots desktop (`1366×768` ou `1920×1080`) usando apenas dados fictícios.
- [ ] Informar URL da política de privacidade (`https://sistema-doacoes-app.pages.dev/privacy`), classificação etária (IARC) e credenciais + roteiro de teste nas *Notes for certification*.
- [ ] Submeter em modo **Oculto (link direto / grupo de teste)**.
- [ ] Após aprovação, instalar o app real vindo da Microsoft Store no Windows, validar todos os fluxos e então mudar a visibilidade para **Público**.
