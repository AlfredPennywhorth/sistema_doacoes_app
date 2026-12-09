# Kit de Submissão — Microsoft Store (Partner Center & PWABuilder)

**Aplicativo:** Sistema de Doações  
**Versão inicial (MSIX):** `1.0.0.0`  
**URL de produção (PWA):** `https://sistema-doacoes-app.pages.dev`  
**Data de preparação:** 08/12/2026

---

## 1. Identidade Reservada (PWABuilder & Partner Center)

Use exatamente estes dados ao gerar o pacote MSIX no [PWABuilder](https://www.pwabuilder.com/) após o deploy de produção no Cloudflare Pages:

| Campo | Valor |
| --- | --- |
| **Store ID** | `9PDD6D61CVNX` |
| **Package ID** | `AndrWilliamdeSouza.SistemadeDoaes` |
| **Publisher ID** | `CN=2B420EBA-3C60-4C37-9AB4-812AA425CA15` |
| **Publisher display name** | `André William de Souza` |
| **Version** | `1.0.0.0` |
| **URL auditada no PWABuilder** | `https://sistema-doacoes-app.pages.dev` |

---

## 2. Store Listing — Português (Brasil) (`pt-BR`)

Textos prontos para copiar e colar na aba **Store listings → Portuguese (Brazil)** do Partner Center:

### Nome do aplicativo
`Sistema de Doações`

### Descrição curta *(até 100 caracteres — ideal para vitrine/busca)*
`Conecte doadores a quem precisa: publique, encontre no mapa e retire doações com segurança.`

### Descrição completa
```text
O Sistema de Doações é uma plataforma filantrópica criada para conectar pessoas que desejam doar itens em bom estado a pessoas e famílias que precisam deles.

Com uma experiência simples, transparente e focada em privacidade, você pode:

• Explorar doações no mapa: visualize doações disponíveis e pontos de apoio aprovados por região, utilizando localização aproximada para proteger a privacidade de quem doa.
• Navegar pela Vitrine: filtre e encontre itens disponíveis com fotos, descrição e detalhes de retirada.
• Publicar uma doação: cadastre itens que você não utiliza mais, adicione fotos e informe o local de retirada ou entrega em ponto de apoio.
• Reservar e acompanhar pedidos: solicite um item disponível e acompanhe o status da retirada com autorização explícita do doador.
• Privacidade e controle dos seus dados: endereços residenciais exatos nunca são exibidos publicamente no mapa e só são liberados após autorização do doador para a retirada. Você também pode excluir sua conta e seus dados a qualquer momento pelo aplicativo ou pela web.

Baixe gratuitamente e ajude a transformar itens parados em solidariedade.
```

### Novidades nesta versão (`What's new in this version`)
```text
Versão inicial (1.0.0.0) do Sistema de Doações para Windows:
• Mapa interativo com localização aproximada de doações e pontos de apoio aprovados.
• Vitrine de itens disponíveis e painel de pedidos/reservas.
• Fluxo de publicação de doações com proteção de endereço residencial e autorização explícita para retirada.
• Páginas integradas de Ajuda, Política de Privacidade e Exclusão de Conta.
```

### Recursos do produto (`Product features` — itens curtos)
- `Mapa interativo com localização aproximada (privacidade por padrão)`
- `Vitrine de doações disponíveis com busca e detalhes dos itens`
- `Reserva e liberação de retirada com autorização explícita do doador`
- `Cadastro de doações com envio de fotos e endereço protegido`
- `Central de ajuda, política de privacidade e exclusão de conta integradas`

### Palavras-chave (`Search terms` — até 7 termos)
1. `doações`
2. `solidariedade`
3. `filantropia`
4. `caridade`
5. `ajuda`
6. `comunidade`
7. `doar`

### URLs e Contato de Suporte
- **Privacy policy URL:** `https://sistema-doacoes-app.pages.dev/privacy`
- **Website (opcional):** `https://sistema-doacoes-app.pages.dev`
- **Support contact info (e-mail):** `aws311274@gmail.com`
- **Category:** `Social` ou `Lifestyle` *(alinhado ao `manifest.json`: `["social", "lifestyle"]`)*

---

## 3. Notes for Certification (Partner Center → Submission Options)

> [!IMPORTANT]
> Antes de submeter, crie uma **conta de teste dedicada** (usuário comum, **não-admin**, sem dados pessoais reais) no Supabase de produção e substitua `<EMAIL_CONTA_TESTE>` e `<SENHA_CONTA_TESTE>` abaixo.

### Versão recomendada (Inglês — facilita a certificação global)
```text
Hello Microsoft Certification Team,

Sistema de Doações is a philanthropic platform (Portuguese - Brazil UI) connecting donors with people in need of donated items.

Test account (regular non-admin user, dedicated for certification):
- Email: <EMAIL_CONTA_TESTE>
- Password: <SENHA_CONTA_TESTE>

How to test the app:
1. Launch the app and sign in using the test credentials above (or browse public routes such as /privacy and /help).
2. Map tab ("Mapa"): view approximate public locations of available donations and approved support warehouses.
3. Showcase tab ("Vitrine"): browse available items and open any item detail page (/donate/<id>).
4. Requests tab ("Pedidos"): view active donation requests/reservations.
5. Settings & Privacy: open Settings to verify Privacy Policy (/privacy), Help (/help), and account deletion flow (/delete-account). Please do NOT delete the test account during certification if re-testing is needed.

Privacy note:
Exact residential pickup addresses are never shown publicly on the map; they are protected by server-side Row Level Security (RLS) and only shared after explicit donor authorization.

Contact email for any certification questions: aws311274@gmail.com
Thank you!
```

---

## 4. Checklist de Capturas de Tela (Screenshots Desktop)

O Partner Center exige **pelo menos 1 screenshot Desktop** (recomendado: **4 a 5 capturas** em `1366×768` ou `1920×1080`, formato PNG, sem dados pessoais reais visíveis):

1. [ ] **Tela inicial / Mapa (`Mapa`):** mostrando o mapa MapLibre carregado com marcadores públicos aproximados e interface limpa.
2. [ ] **Vitrine (`Vitrine`):** lista de doações disponíveis com fotos/placeholders e barra superior nítida.
3. [ ] **Detalhe de uma doação (`/donate/<id>`):** exibindo foto, descrição e botão de reserva/solicitação (usando item de exemplo sem dados pessoais sensíveis).
4. [ ] **Pedidos / Ajuda (`Pedidos` ou `/help`):** demonstrando o fluxo de acompanhamento ou orientações de uso e privacidade.

> [!TIP]
> Capture as telas no **Microsoft Edge** (ou no próprio PWA instalado em janela desktop `1366×768` ou `1920×1080`), usando apenas a conta de teste dedicada e itens fictícios.

---

## 5. Classificação Etária (IARC) e Visibilidade Inicial

- **Classificação Etária (Age ratings / IARC):** preencher o questionário no Partner Center marcando que o app **não contém** violência, conteúdo sexual, jogos de azar, linguagem imprópria etc., e informar que possui **conteúdo gerado por usuários (UGC)** (cadastro de doações com texto/foto). Isso normalmente resulta em classificação **Livre / Everyone (E / 3+)** ou equivalente com aviso de interação de usuários.
- **Pricing and availability:**
  - Preço: **Gratuito (Free)**
  - Mercados: **Brasil** *(ou todos os mercados, conforme preferência)*
  - **Visibilidade inicial (Discoverability):** selecionar **Make this product available but not discoverable in the Store (Direct link / Private audience)** — modo **Oculto**.
- **Validação pós-aprovação:**
  1. Instalar o aplicativo real a partir do link direto da Microsoft Store no Windows.
  2. Validar login, mapa, Vitrine, Pedidos, reserva/retirada, `/privacy`, `/help` e `/delete-account`.
  3. Estando tudo aprovado, criar uma atualização apenas alterando **Discoverability → Public** (Público).
