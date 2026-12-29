# MEMORY.md. Memória Permanente do Projeto

## Produto
- News Curator é um SaaS multi-tenant para curadoria de notícias.
- Usuários trabalham dentro de Workspaces.
- Workspaces possuem planos, limites, fontes RSS, configurações, artigos e sites WordPress.
- Publicação exige aprovação explícita.
- Processamento RSS é manual e limitado pelo billing conforme as regras existentes.

## Stack
- Next.js App Router.
- TypeScript.
- Prisma.
- PostgreSQL.
- Tailwind CSS v4.
- Vercel.
- NextAuth/Auth.js.

## Multi-tenant
- `Workspace` é o tenant.
- `WorkspaceUser` conecta usuários ao tenant.
- Dados de domínio usam `workspaceId`.
- O isolamento tenant-per-row é obrigatório.

## WordPress. Nova arquitetura
A partir da Phase 8:

- `WordPressSite` representa um destino WordPress.
- Um Workspace pode possuir vários WordPressSites.
- `Source` continua sendo global dentro do Workspace.
- Feed e WordPress possuem relação N:N.
- A relação deve possuir override de prompt por destino.
- `Article` deve conhecer o `wordpressSiteId` quando o artigo tiver destino definido.

A antiga configuração `wordpressConnection` é tratada como legado/migração e não como representação permanente de múltiplos sites.

## Prompt
Há configuração global de prompt no Workspace.

A Phase 8 acrescenta:

- prompt default do WordPress;
- prompt default do Feed;
- override Feed ↔ WordPress.

Precedência:

`Feed ↔ WordPress override → Feed default → WordPress default → Workspace default`.

A regra deve ser centralizada.

## Feeds
`Source` contém, entre outros:
- name
- rssUrl
- active
- creditName
- defaultPromptType, se adotado na implementação.

A associação a WordPress ocorre por entidade N:N.

O cadastro de Feed pode ser global e também pode ser iniciado dentro da tela de um WordPress, criando e associando em uma operação.

Na listagem de artigos, filtros obrigatórios da Phase 8:
- data;
- Feed;
- WordPressSite.

O card deve exibir a data editorial do feed, preferencialmente `originalPublishedAt`.

## Billing
Já existem Plan, Subscription, Invoice e BillingService.

A Phase 9 deve reutilizar o BillingService para calcular limites/uso sempre que possível.

## Backoffice
- Backoffice é uma área administrativa da mesma aplicação.
- Usuários comuns não podem acessá-lo.
- `User.isSuperAdmin` é a autorização global.
- `WorkspaceUser.role` não substitui SuperAdmin.
- O Backoffice administra Workspaces exibidos como Empresas.
- Não criar `Company` duplicada sem necessidade.

## Planos
A Phase 9 adiciona administração de Features/limites.

Modelo sugerido:
- `Feature`
- `PlanFeature`

`PlanFeature` deve permitir enabled e limit quando aplicável.

## SuperAdmin
Seed idempotente com:

`SUPERADMIN_EMAIL`
`SUPERADMIN_PASSWORD`

Senha nunca deve ser impressa em logs.

## Segurança
- Secrets continuam criptografados com AES-256-GCM.
- Nunca exibir secrets descriptografados no Backoffice.
- APIs do Backoffice validam `isSuperAdmin` server-side.
- Toda alteração de Workspace/Empresa deve validar o alvo no servidor.

# Phase 10+. Affiliate Platform

## Direção
O GeraFeed evolui para plataforma central de catálogo, conteúdo afiliado e publicação multicanal. WordPress permanece como destino, não fonte da verdade.

## Mercado Livre MVP
- conta e canal já validados externamente;
- curadoria é feita no Mercado Livre;
- `affiliateUrl` é colado no GeraFeed;
- sistema resolve e importa metadados;
- sem scraping do Portal do Afiliado;
- sem credenciais Mercado Livre no GeraFeed.

## Importação
Guardar `affiliateUrl`, `resolvedUrl`, `externalProductId` quando disponível, `metadataSource` e `metadataLastFetchedAt`. Resultado pode ser COMPLETE/PARTIAL/FAILED. Dados ausentes nunca são inventados.

## Segurança
Resolver de links possui proteção SSRF e valida todos os redirects.

## Domínio
`AffiliateProgram` representa programa/marketplace. `Product` é o produto conceitual (com ficha técnica, specs, prós/contras e avaliação). `ProductOffer` é a oferta comercial concreta e contém o link de afiliado, seller, preço e carimbos de sincronização. `ProductCategory` provê taxonomia hierárquica por workspace com reparenting seguro na exclusão.

## Catálogo e Merge Policy
- Refresh de produtos e ofertas é estritamente manual/on-demand (sem cron jobs).
- Merge policy preserva rigorosamente alterações editoriais manuais (`description`, `specs`, `pros`, `cons`, `rating`) ao atualizar snapshots de preços e disponibilidade das ofertas.
- Slugs de produtos e categorias possuem unicidade isolada por Workspace (`[workspaceId, slug]`).

## Entitlements
- AFFILIATE_MODULE
- AFFILIATE_ANALYTICS
- AFFILIATE_MAX_PRODUCTS
- AFFILIATE_MAX_PROGRAMS

## Conteúdo
Tipos: PRODUCT_REVIEW, COMPARISON, BEST_PRODUCTS, BUYING_GUIDE, PROBLEM_SOLUTION, DEALS, SEASONAL. Cada tipo pode usar PromptTemplate próprio.

## Conteúdo canônico
Conteúdo comercial novo deve ser estruturado e independente de WordPress. Renderer resolve ProductOffer no momento da publicação.

## Publisher
Criar `PublisherAdapter`. Primeiro: WordPress. Futuro: Blogger e destinos próprios.

## Analytics
Inicialmente somente `AffiliateClick`. Vendas/comissões dependem de fonte oficial/importação confiável.

# Phase 14. Limites de Plano, Restrições de IA & Correções de UX

## Limites de plano expandidos
O modelo `Plan` possui `maxArticles` (mensal) e `maxDailyArticles` (diário) e `maxWordPressSites`. O `BillingService` suporta os recursos `ARTICLES`, `ARTICLES_DAILY` e `WORDPRESS_SITES`. Ao processar artigos, ambos os limites (diário e mensal) devem ser verificados. A resposta de limite deve indicar qual foi violado e quando ele será renovado.

## Features de restrição de IA
Três features booleanas novas controlam restrições do plano na tela de configurações de IA:
- `ai_unlimited_niches`: quando `false`, somente Política, Negócios e Meio Ambiente ficam habilitados como área de atuação.
- `ai_unlimited_styles`: quando `false`, somente Sério, Informativo, Alegre e Atraente ficam habilitados como estilos de escrita.
- `ai_advanced_providers`: quando `false`, somente OpenAI e OpenAI-Compatible ficam habilitados como provedores.

A validação é feita tanto no client (UI desabilita visualmente com badge "Upgrade") quanto no servidor (endpoint rejeita com 403 se o valor escolhido não for permitido para o plano).

## Preview de System Prompt removido
O bloco de preview live do system prompt foi removido da tela `/settings/ai`. A função `buildSystemPrompt` continua existindo para uso interno no processamento de IA; somente o componente de exibição foi removido.

## Afiliados: rota raiz e navegação
A rota `/affiliates` redireciona para `/affiliates/products`. A Sidebar exibe links de afiliados de forma coerente sem duplicação. O layout das telas de afiliados segue o design system.

# Phase 17+. Product Intelligence & Publishing

## Importação enriquecida
Mercado Livre importa de forma estruturada:
- Valor: preço atual e preço anterior (`price`, `oldPrice`).
- Vendedor / Loja Oficial (`seller`).
- Cor e variações selecionadas (`specs.Cor`).
- Bloco "O que você precisa saber sobre este produto" (`specs["O que você precisa saber"]`).
- Especificações / Tabela de características completas (marca, modelo, capacidade, formato de venda, unidades por kit, dimensões, forma).
- Descrição detalhada (`description`, `sourceDescription`).
- Opiniões do produto (`sourceRating`, `sourceReviewCount`, resumo de IA e até 5 amostras de reviews públicos).

## Source x Editorial
Product mantém dados editoriais separados de source metadata. Marketplace category é sugestão, não ProductCategory interna.

## ProductReferenceSource
Produto pode ter URLs externas. Sistema faz Safe Fetch e resumo por IA; resumos entram como grounding de Reviews/Comparações/Guias.

## Publicar Posts
Dashboard fica informativo. Central de Publicação possui RSS/Notícias e Conteúdo Affiliate.

## RSS Affiliate
Notícias podem receber ArticleAffiliatePlacement com produtos sugeridos pela IA e aprovados pelo usuário. Renderer resolve ProductOffer no publish.

## Prompts Affiliate
Prompts passam a ser globais e gerenciados no Backoffice. Workspace não edita PromptTemplate Affiliate. Contexto de nicho/estilo do Workspace pode continuar como input permitido.

# Phase 20. Billing Asaas Production Ready

## Estado existente

O projeto já possui:
- Plan;
- Subscription;
- Invoice;
- BillingService;
- PaymentProvider;
- AsaasProvider;
- Backoffice de Planos/Empresas;
- Feature/PlanFeature.

A Phase 20 evolui essa base. Não criar um segundo domínio de billing em paralelo.

## Plan Pricing

Plan passa a suportar:
- `monthlyPrice`;
- `annualDiscountPercent`.

Preço anual é derivado:

```text
monthlyPrice * 12 * (1 - annualDiscountPercent / 100)
```

Não persistir annualPrice como fonte primária, salvo necessidade técnica justificada.

## Billing Cycle

Ciclos comerciais:
- MONTHLY;
- YEARLY.

Asaas usa ciclos equivalentes.

## Snapshot

Subscription guarda o valor efetivamente contratado.

Mudança no preço do Plan não altera automaticamente assinaturas existentes.

## Sem fidelidade

Cancelamento interrompe renovação futura.

Acesso permanece até o fim do período já pago.

Não há pró-rata/reembolso automático nesta fase.

## BillingProfile

Workspace possui dados cadastrais necessários para cobrança e `asaasCustomerId`.

- O modelo `BillingProfile` armazena dados cadastrais de cobrança por Workspace com relação `1:1` (`workspaceId @unique`).
- O `providerCustomerId` no `BillingProfile` é automaticamente mantido em sincronia com `workspace.asaasCustomerId`.
- Módulo `src/lib/billing-profile-validation.ts` contém validação matemática pura de CPF/CNPJ e mascaramento PII, isolado de importações do Prisma para permitir importação segura em Client Components sem vazar módulos nativos do Node.js (`net`, `fs`, `tls`).
- Endpoints e formulários de cobrança rejeitam estritamente qualquer campo relativo a cartão de crédito (número, CVV, validade).
- `PaymentGateway` v2 expõe a propriedade `capabilities` (`customer`, `checkout`, `subscription`, `payments`, `webhooks`).
- `AsaasGateway.ensureCustomer` é 100% idempotente: reconcilia por ID salvo no banco, por `externalReference` (workspaceId) e por `cpfCnpj` limpo antes de criar novos clientes no Asaas.
- O checkout de contratação exige `BillingProfile` prévio. O cálculo do `amount` é 100% server-side e grava uma `BillingCheckoutSession` em status `PENDING`. O retorno do navegador no callback (`?checkout=success`) exibe aviso de pendência financeira e não ativa planos antes do evento de Webhook.

Usar `workspaceId` como `externalReference` ou referência equivalente do provider sempre que possível.

Evitar duplicar Customer no Asaas.

## Payment Methods

MVP:
- CREDIT_CARD;
- BOLETO;
- PIX, somente após contrato testado em sandbox.

Cartão:
- preferir Hosted Checkout Asaas;
- GeraFeed não recebe dados brutos de cartão.

Pix Automático é fora de escopo da Phase 20.

## Asaas Subscription

Subscription do Asaas agenda cobranças.

Payments gerados pela assinatura representam cada competência/período.

## Invoice / Payment Ledger

O GeraFeed mantém histórico local de:
- valor;
- vencimento;
- forma;
- status;
- providerPaymentId;
- confirmedAt;
- receivedAt;
- refundedAt;
- subscriptionId.

Não armazenar dados de cartão.

## Webhook

- `asaas-access-token`;
- token distinto da API Key;
- idempotência por event.id;
- evento duplicado retorna sucesso sem duplicar efeitos;
- campos desconhecidos não quebram o parser.

## Access Control

BillingService passa a considerar:
- plano;
- subscription local;
- currentPeriodEnd;
- cancelAtPeriodEnd;
- payment state;
- grace period.

## Reconciliation

Backoffice possui ação manual de sincronização com Asaas.

Sem cron nesta fase.

## Backoffice

Empresa/Workspace deve mostrar:
- plano;
- ciclo;
- valor;
- forma;
- status;
- próxima cobrança;
- cancelamento;
- pagamentos.

SuperAdmin nunca vê cartão/CVV.

## Checkout

Retorno do navegador não é confirmação financeira.

Webhook/reconciliation é a fonte financeira.

## Asaas Hosted Checkout (invoiceUrl)

A contratação de planos no Asaas deve ser feita gerando a assinatura (`POST /v3/subscriptions`) e, em seguida, capturando a `invoiceUrl` do primeiro pagamento (`GET /v3/subscriptions/{id}/payments`). Isso garante que o cliente seja direcionado à página oficial de pagamento do Asaas, que suporta Cartão de Crédito, Pix (QR Code/Copia e Cola) e Boleto de forma nativa e associada corretamente à assinatura gerada para aquele cliente. A tela de Upgrade deve tratar o redirecionamento com cuidado, e nunca enviar o cliente para a tela de "sucesso" se o `checkoutUrl` estiver ausente.

## Design System GeraFeed (Phase 22+)
- **Identidade**: "Conteúdo que flui. Inteligência que publica."
- **Paleta**: Primary Blue (`#2563EB`), Primary Purple (`#7C3AED`), Accent Teal (`#00C2A8`), Dark/Ink (`#0F172A`), Muted (`#64748B`), Light Surface (`#F1F5F9`).
- **Gradiente**: `linear-gradient(135deg, #2563EB 0%, #7C3AED 100%)`.
- **Tipografia**: Sora (Títulos/Destaques) e Inter (Interface/Textos) via `next/font/google`.
- **Tema**: Suporte estrito a Light Mode e Dark Mode sem duplicar componentes JSX.
- **Tokens Semânticos**: Uso estrito de variáveis CSS (`--background`, `--foreground`, `--surface`, `--primary`, `--muted`, etc.) mapeadas no Tailwind CSS 4 via `@theme inline`.
- **Componentes Primitivos**: `class-variance-authority` (CVA), `clsx`, `tailwind-merge`.
- **Acessibilidade**: Foco visível obrigatório (`focus-visible:ring-2`), rótulos associados e contraste WCAG.
- **Isolamento de Fases**: A Phase 22 é restrita à fundação e vitrine (`/backoffice/design-system`). A migração de telas existentes é realizada nas Fases 23 a 27 sob autorização.

# Phase 28+. SEO & Organic Acquisition

- O domínio público canônico do GeraFeed é `https://www.gerafeed.com.br`.
- SEO técnico é implementado usando recursos do Next.js App Router sempre que possível.
- Rotas autenticadas e Backoffice não fazem parte do sitemap.
- Login e cadastro não devem herdar metadata comercial da home e devem permanecer fora do índice.
- Google Search Console deve preferir propriedade de domínio validada por DNS.
- GTM é a camada única de deployment das tags Google na Phase 28.
- GA4 é configurado dentro do GTM para evitar disparo duplicado.
- Analytics nunca recebe PII ou secrets.
- Consentimento analítico deve ter escolha explícita e possibilidade de alteração.
- Structured data nunca inventa reviews, ratings, clientes, preços ou métricas.
- Posicionamento comercial recomendado: curadoria editorial assistida por IA, automação editorial WordPress e publicação multissite.
- Evitar promessa de "anti-plágio" como eixo de SEO/marketing.
- Landing pages iniciais: como-funciona, automacao-wordpress, rss-para-wordpress, curadoria-de-conteudo-com-ia, para-agencias, para-portais-de-noticias.
- Blog usa fundação simples compatível com Vercel, preferencialmente filesystem Markdown/MDX se não existir CMS.

# Phase 29. Funil de Aquisição, Email OTP & Checkout Asaas

- **Email Service Desacoplado**:
  - `src/lib/mail/` centraliza todo envio de e-mails via `EmailAdapter`.
  - A aplicação suporta `resend`, `smtp` (Nodemailer) e `mock` via `EMAIL_PROVIDER`.
  - Mecanismo de Fallback Automático: se `EMAIL_PROVIDER="resend"` e o envio falhar (ex: cota excedida), tenta automaticamente via SMTP como contingência de alta disponibilidade.
  - Novos provedores (ex: Mailgun) só exigem uma nova classe que implementa o contrato `EmailAdapter`.
- **Validação de E-mail Anti-Fake (OTP 6 dígitos)**:
  - O código numérico OTP de 6 dígitos é gerado de forma criptográfica e gravado em `VerificationToken` com 15 minutos de validade.
  - A verificação é inline (na própria tela de cadastro), evitando perda de conversão e mantendo a aba aberta.
  - Nenhuma conta é criada sem validação prévia de e-mail.
- **Segurança de Credenciais**:
  - Senhas são armazenadas como hash seguro via `bcryptjs` com fator de custo (SALT) de 10 rounds em `User.passwordHash`.
  - O `authorize` em `src/auth.ts` valida via `bcrypt.compare`.
- **Funil de Compra e Onboarding de Cobrança**:
  - O carrossel de planos na Home propaga parâmetros de plano (`plan` e `cycle`).
  - Plano Free: segue direto para `/dashboard` após cadastro.
  - Planos Pagos: o usuário preenche dados fiscais (`BillingProfile`) e é redirecionado para a `checkoutUrl` retornada pela rota `/api/billing/checkout` integrada ao Asaas.


# Phase 30 — Shopee e edição de afiliados (Concluída)

- **Escopo e Arquitetura Entregues**:
  - Integração Shopee com parsing resiliente de shortlinks/URLs canônicas, preview read-only e importação com fallback manual quando a extração for parcial (`PARTIAL`).
  - Cinco layouts visuais de afiliados (`PRODUCT_CARD`, `PRODUCT_GROUP` [GRID e LIST], `COMPARISON_TABLE`, `BADGE`, `BUTTON_ONLY`) compartilhados entre preview e publicação WordPress.
  - Tabela de comparação renderizada em HTML semântico com colunas responsivas e safe sponsored links (`rel="sponsored nofollow noopener"`).
  - Preservação de imagens originais de produtos nos templates comerciais com cards posicionados deterministicamente no meio e final do artigo.
  - Inserção de blocos de recomendação no cursor do editor com split seguro de HTML sem quebrar tags inline ou parágrafos, modal intuitivo e round-trip sem perdas.
  - Aba de gestão "Conteúdo & Pesquisa" no catálogo com atalho direto para geração de reviews com produto pré-selecionado (`/publishing/affiliate?productId=...`).
- **Persistência Atômica e Entitlements (`ArticlePersistenceService`)**:
  - Salva em transação atômica (`prisma.$transaction`), sincronizando `canonicalContent` JSON, marcadores HTML `<!-- gerafeed-block:... -->` e relações `ArticleProduct`.
  - Produtos-base de geração são preservados via `meta.baseProductIds`, mesmo se blocos forem removidos do corpo.
  - Produtos adicionados manualmente via editor de blocos criam vínculos em `ArticleProduct` e são removidos quando o último bloco do produto for excluído.
  - Bloqueio rígido em salvamentos com blocos de afiliados para planos sem `AFFILIATE_MODULE` (HTTP 403 Forbidden). Leitura permanece permitida; salvamento após remoção de todos os blocos é permitido.
  - Validação estrita de tenant (HTTP 404 para produtos/artigos de outro workspace) e integridade de ofertas (HTTP 409 para ofertas que não pertencem ao produto).
- **Publicação e Ciclo de Vida WordPress**:
  - Injeção obrigatória de um único bloco de disclosure de afiliados no topo do post (`nc-affiliate-disclosure`).
  - Script não-bloqueante de rastreamento de cliques com tokens seguros HMAC por ocorrência e deduplicação (`__nc_tracking_initialized`).
  - Edição posterior de artigos publicados marca `needsRepublish: true` sem republicar automaticamente.
  - Republicação via `PublicationSyncService.republishArticle` regenera o HTML, envia ao WordPress e limpa a flag `needsRepublish`.
- **Ambiente de Testes**:
  - Testes Phase 30 usam dados temporários no PostgreSQL local com rollback/cleanup próprio.
  - Variável `process.env.TEST_WORKSPACE_ID` permite execução de rotas e serviços em rotinas de teste automatizadas fora da sessão HTTP de cookies do NextAuth.

# Phase 31 — Sistema de Log de Erros, Diagnóstico e Auditoria no Backoffice

- **Modelos de Diagnóstico no Banco de Dados**:
  - `SystemErrorLog`: armazena `id`, `workspaceId` (opcional), `userId`, `userEmail`, `userName`, `screen`, `path`, `method`, `query` (JSON sanitizado sem credenciais), `module` (enum/string: AI, RSS, BILLING, WORDPRESS, AFFILIATES, AUTH, BACKOFFICE, GENERAL), `errorMessage` (bruta original), `errorStack` (stack trace completo), `statusCode`, `ipAddress`, `userAgent` e `createdAt`.
  - `SystemSetting`: tabela global para chave/valor do sistema (`error_log_retention_days = 180` por padrão).
- **Diretriz de Mascaramento e Logging**:
  - Usuários finais recebem mensagens amigáveis mascaradas e notificação popup pequena no canto da tela (toast minimalista).
  - Desenvolvedor e suporte acessam os dados brutos e stack trace completo no Backoffice para simulação e reprodução de incidentes.
  - Logging no servidor é não-bloqueante: uma falha ao persistir o log nunca derruba a requisição.

# Phase 32 — Recuperação de Senha ("Esqueceu a Senha") com Código de Segurança via E-mail

- **Isolamento de Escopo e Segurança de Tokens**:
  - `VerificationToken` é reutilizado com prefixo de propósito: `identifier: password-reset:${cleanEmail}` para evitar colisão ou reuso cruzado com tokens de cadastro.
  - O código numérico OTP de 6 dígitos gerado via `generateOtpCode()` possui validade estrita de 15 minutos e expiração atômica após o uso (`single-use`).
- **Resistência contra User Enumeration**:
  - A rota `POST /api/auth/forgot-password/send-code` retorna HTTP 200 e resposta idêntica independentemente do e-mail existir ou não na base de dados, prevenindo enumeração de contas.
  - Proteção anti-flood impõe cooldown de 60 segundos entre solicitações para o mesmo e-mail (HTTP 429).
- **Interface e Rotas Públicas**:
  - Rota `/forgot-password` liberada no matcher do Next.js Proxy (`src/proxy.ts`).
  - Tela de login possui link direto "Esqueceu a senha?".
  - A página `/forgot-password` opera com layout split Dark Mode, fluxo em 2 passos (solicitação de e-mail e validação de OTP + nova senha com confirmação), timer regressivo de reenvio e feedback visual de conclusão.




## Prompts de afiliados — Review e Comparativo (Task 266)
- Instruções padrão ficam em `src/lib/affiliate/editorial-prompts.ts`; o template
  global ativo no banco continua tendo precedência sobre o default em código.
- Geradores de review/comparativo enviam `GenerateArticleInput.systemPrompt`
  resolvido no servidor. `buildArticlePrompts` preserva RSS quando ele está ausente.
- Alterar defaults não atualiza registros existentes. No banco local, usar
  `scripts/update-affiliate-editorial-prompts.ts --apply` para versionar somente
  esses dois formatos; demais ambientes via Backoffice SuperAdmin.
- Referências visuais são exemplos de estrutura, não evidência de teste físico.
  Notas, selos e vencedores não devem ser atribuídos automaticamente.


# Phase 35 — Criação Manual de Matérias (Pauta/Entrevista/Texto), 4 Níveis de Complemento, Upload de Fotos e Geração de Fotos pela Matéria

- **4 Níveis de Complemento (`CompletionLevel` em `src/lib/ai/manual-prompts.ts`)**:
  - `FORMAT_ONLY` (**Formatar**): Não altera o texto do usuário; apenas organiza parágrafos (`<p>`), listas e subtítulos existentes, preenchendo SEO/Resumo/Tags. Possui fallback determinístico (`formatRawTextToHtmlParagraphs`) caso nenhum provedor de IA esteja configurado.
  - `LIGHT` (**Leve**): Formata, faz pequenas alterações dentro do estilo configurado (`PromptSettings`) e insere pequenos trechos de transição.
  - `MEDIUM` (**Média**): Formata, faz alterações pontuais dentro do estilo configurado e insere trechos criados pela IA.
  - `LARGE` (**Grande**): Formata, faz alterações e complementação ampla da matéria dentro do estilo configurado, inserindo grandes partes de trechos criados pela IA.
- **Upload de Fotos e Imagens (`POST /api/images/upload` e `src/lib/imageProcessor.ts`)**:
  - Suporta envio de Foto de Capa (com geração automática da versão invertida Sharp) e Fotos do Corpo da Matéria (distribuídas entre os parágrafos via `distributeImagesInHtmlContent` ou inseridas sob demanda na tela de revisão `/articles/[id]`).
  - Na publicação para o WordPress (`publishArticleToWordPress`), imagens inline em formato Data URI no corpo do HTML são enviadas automaticamente para a Biblioteca de Mídia do WordPress (`/wp-json/wp/v2/media`) via `replaceInlineDataUriImagesWithWordPressMedia` e substituídas pela URL pública (`source_url`).
- **Criar Fotos através da Matéria (IA)**:
  - Disponível tanto na tela de criação (`/publishing/manual`) quanto na tela de Revisão Editorial (`/articles/[id]`), permitindo escolher o estilo visual (`REALISTIC`, `CARTOON`, `DRAWING`, `SATIRICAL_CARTOON`, `CUSTOM`), definir como capa (`AI_GENERATED`) e/ou inserir no corpo do texto.


# Phase 36 — Geração de Imagens com IA Gratuita (Hugging Face & Pollinations.ai)

- **Diagnóstico Técnico do Hugging Face (2026-11-04)**:
  - O domínio legado `api-inference.huggingface.co` foi substituído por `router.huggingface.co`.
  - O repositório `Freepik/flux.1-lite-8B` possui `inferenceProviderMapping: {}` (apenas pesos para download local; retorna HTTP 400 na API serverless), e o Space `Freepik/F-Lite` está `PAUSED`.
  - Para contas gratuitas no Hugging Face com token `hf_...` (`inference.serverless.write`), a geração gratuita de imagens funciona via API ZeroGPU/Gradio oficial (`https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/call/infer`) autenticada com `Authorization: Bearer hf_...` (~6s para 1024x1024), além de suportar `https://router.huggingface.co/hf-inference/models/...` quando houver créditos/suporte.
- **Pollinations.ai**:
  - Endpoint `https://image.pollinations.ai/prompt/{prompt}?model=flux&width=1024&height=1024&nologo=true` gera imagens FLUX gratuitamente sem necessidade de chave de API.
- **Preservação de Provedores**:
  - Os provedores `openai` (DALL-E 3), `gemini` (Imagen 3) e `openrouter` (FLUX) permanecem ativos ao lado de `huggingface` e `pollinations`.


# Phase 37 — Descrição de Produto com IA Focada em Vendas e Publicação no WordPress (WooCommerce)

- **Copywriting Persuasivo AIDA para Produtos (`ProductSalesCopyService`)**:
  - O framework AIDA (Atenção, Interesse, Desejo, Ação) é aplicado na importação de produtos de afiliados e na tela de detalhes do produto.
  - A IA gera simultaneamente:
    1. `shortDescription`: Resumo de impacto magnético (2-3 frases) com foco no gancho de atenção e benefício principal, posicionado no topo da página do WooCommerce ao lado do botão de compra.
    2. `description`: Descrição completa estruturada em HTML semântico (`<p>`, `<h3>`, `<ul>`, `<li>`, `<strong>`), convertendo especificações frias em benefícios práticos.
    3. `pros`: Destaques e pontos fortes reais do produto para rápida assimilação visual.
  - O fallback determinístico (`generateDeterministicSalesCopy`) produz copy rica sem alucinar especificações técnicas ou inventar dados falsos.
  - Limpeza de texto (`cleanDescriptionText`) remove automaticamente ruídos e boilerplates de marketplaces (garantias de vendedor, devoluções, menções a frete grátis, etc.).
- **Publicação no WordPress / WooCommerce (`WooCommercePublisherService`)**:
  - Utiliza os Application Passwords do WordPress via Basic Auth segura para acessar a REST API oficial do WooCommerce (`/wp-json/wc/v3/products`).
  - Suporta produtos do tipo `external` (perfeito para afiliados: botão customizado redireciona diretamente para o link de afiliado `external_url`) e do tipo `simple`.
  - Envia preços formatados com duas casas decimais (`regular_price`, `sale_price`), imagens de produto via upload no WordPress Media (`/wp-json/wp/v2/media`) e especificações técnicas mapeadas como atributos visíveis (`attributes`).
  - Idempotência: caso o produto já possua `woocommerceProductId`, o serviço envia `PUT /wp-json/wc/v3/products/{id}` atualizando o registro existente sem duplicar.
  - Fallback transparente: quando `/wc/v3/products` não está habilitado (HTTP 404), o serviço faz fallback automático para o Custom Post Type `/wp-json/wp/v2/product` gravando meta-fields do WooCommerce (`_regular_price`, `_sale_price`, `_product_url`, `_button_text`).
  - Campos persistidos no model `Product`: `shortDescription`, `wordpressSiteId`, `woocommerceProductId`, `woocommerceProductUrl`, `woocommerceProductType` e `woocommerceLastSyncedAt`.


# Phase 38 — Chaves da API do WooCommerce nos Destinos WordPress (Multi-Site) com Guardrail de Plano de Afiliados

- **Chaves de API do WooCommerce por Destino WordPress (`WordPressSite`)**:
  - As chaves de API da WooCommerce REST API (`Consumer Key` no formato `ck_...` e `Consumer Secret` no formato `cs_...`) são configuradas individualmente por site WordPress na tela `/settings/wordpress`.
  - O segredo (`Consumer Secret`) é criptografado em repouso no PostgreSQL via AES-256-GCM (`v1:...`) através de `encryptedWooCommerceSecret`, e nunca trafega para o navegador do cliente. O helper `sanitizeWordPressSite` expõe apenas `woocommerceConsumerKey: string | null` e o indicador booleano `hasWooCommerceSecret: boolean`.
- **Guardrail de Plano de Afiliados (`BillingService`)**:
  - Tanto o backend (`POST /api/wordpress/sites` e `PATCH /api/wordpress/sites/[id]`) quanto o frontend (`src/app/(app)/settings/wordpress/page.tsx`) verificam se o Workspace possui o módulo de Afiliados ativo via `BillingService.hasFeature(workspaceId, AFFILIATE_FEATURES.MODULE)`.
  - Se um Workspace sem o módulo de afiliados tentar salvar ou atualizar credenciais do WooCommerce, a requisição é rejeitada com HTTP 403 Forbidden. Na interface, exibe-se um card com badge explicativo orientando o upgrade de plano.
- **Endpoint de Teste e Diagnóstico WooCommerce**:
  - Endpoint dedicado `POST /api/wordpress/sites/[id]/test-woocommerce` testa a conectividade chamando `/wp-json/wc/v3/system_status` (com fallback para `/wp-json/wc/v3/products?per_page=1` para roles com permissão restrita).
  - Retorna diagnósticos em linguagem clara para 401 (chaves inválidas/permissões), 404 (WooCommerce inativo ou permalinks não configurados) e 403 (permissões de usuário).
- **Publicação com Autenticação Híbrida Inteligente (`WooCommercePublisherService`)**:
  - Ao publicar produtos do catálogo de afiliados para o WooCommerce, o serviço utiliza `Basic base64(ck:cs)` como autenticação primária para a REST API `/wp-json/wc/v3/products`.
  - Para uploads de arquivos de imagem na biblioteca de mídia do WordPress (`/wp-json/wp/v2/media`), continua utilizando as credenciais de usuário WordPress (`username:applicationPassword`), pois a REST API de mídia do core do WordPress não aceita credenciais do WooCommerce.


# Phase 39 — Cupons de Desconto, Ciclos Promocionais no Asaas, Histórico de Planos e Trava Anti-Fraude de Cadastro de Sites

- **Domínio de Cupons de Desconto (`Coupon`, `CouponPlan`, `CouponRedemption`)**:
  - Gerenciado no Backoffice (`/backoffice/coupons` exclusivo para `isSuperAdmin === true`).
  - Campos principais: `name`, `code` (único, uppercase), `description`, `validFrom`, `validUntil`, relação N:N `plans` (`CouponPlan`), `discountType` (`PERCENTAGE`, `FIXED_DISCOUNT` ou `FIXED_PRICE`), `discountValue`, `durationMonths` (`0` = Para Sempre, `1` = 1º Mês, `3` = 3 Primeiros Meses, $N \ge 0$), `customerType` (`NEW` = Novo, `BASE` = Base, `BOTH` = Ambos), `maxUses`, `maxUsesPerWorkspace` (default `1`), `usedCount` e `active`.
- **Integração com Assinaturas do Asaas e Transição Automática de Valor**:
  - Na contratação com cupom (`POST /api/billing/checkout`) ou aplicação em Cliente Base (`POST /api/billing/coupons/apply`), a assinatura no Asaas é criada (`POST /v3/subscriptions`) ou atualizada (`PUT /v3/subscriptions/{id}` com `"updatePendingPayments": true`) com `value = discountedAmount` (ex.: `R$ 19,90`).
  - Para cupons temporários (`durationMonths > 0`, ex.: 3 meses a R$ 19,90 em um plano de R$ 89,90), a `Subscription` armazena `originalPlanAmount` (`89.90`), `discountedAmount` (`19.90`), `discountDurationMonths` (`3`) e `discountCyclesUsed`.
  - No Webhook do Asaas (`/api/webhooks/asaas`) e na reconciliação (`BillingService.syncWorkspaceWithGateway`), cada cobrança confirmada contabiliza um ciclo promocional usado. Ao atingir `discountCyclesUsed >= discountDurationMonths` (ex.: 3ª cobrança confirmada, ou ao ser gerada a $(N+1)$-ésima fatura), o sistema atualiza automaticamente a assinatura no Asaas via `PUT /v3/subscriptions/{id}` com `{ value: originalPlanAmount, updatePendingPayments: true }`, passando as cobranças seguintes para o valor cheio (`R$ 89,90`).
- **Histórico de Planos (`PlanHistory`)**:
  - Registra toda mudança de plano, ativação, aplicação de cupom, fim de ciclo promocional, cancelamento e reativação, visível em `/settings/billing` e em `/backoffice/companies/[id]`.
- **Histórico Perpétuo e Anti-Fraude de Cadastro de Sites (`SiteRegistrationHistory`)**:
  - Toda URL de site informada no cadastro (`/api/auth/register`) ou em Destinos WordPress (`/api/wordpress/sites`) é normalizada (`normalizedDomain`).
  - A exclusão de um `WordPressSite` nunca apaga o histórico em `SiteRegistrationHistory`.
  - Regra de bloqueio por contas distintas: **1ª conta = OK (`ALLOWED`)**, **2ª conta distinta = OK (`ALLOWED`)**, **3ª conta distinta em diante = BLOQUEADO (`BLOCKED`, HTTP 403)** com mensagem de alerta orientando o usuário a procurar o suporte.
- **Obrigatoriedade de Logs de Erro (`SystemErrorLog`)**:
  - Qualquer erro ou rejeição nos fluxos de cupom, checkout/atualização Asaas ou bloqueio anti-fraude de site gera obrigatoriamente registro detalhado em `SystemErrorLog` via `logSystemError` / `handleApiError`.


# Phase 40 — Hardening de Segurança Pré-Produção (Auditoria de 20 Pontos)

- **Autenticação Robusta (`src/auth.ts`)**:
  - Usuários criados via provedores externos ou sem senha definida (`passwordHash: null`) são bloqueados no login por credenciais (`if (!user.passwordHash) return null;`).
  - Comparação de senhas e tokens utiliza `constantTimeCompare` baseado em `crypto.createHash("sha256")` e `crypto.timingSafeEqual` para imunidade contra timing attacks.
  - O fallback legado para `ADMIN_PASSWORD` foi desativado em produção (`process.env.NODE_ENV !== "production"`).
- **Autorização e Proxy Guard (`src/proxy.ts`, `src/app/(app)/layout.tsx`)**:
  - O Proxy do Next.js intercepta todas as requisições em runtime Node.js, bloqueando rotas privadas com HTTP 401 para `/api/*` e redirecionando para `/login?callbackUrl=...` para páginas navegáveis. Rotas públicas explícitas (`/`, `/login`, `/register`, `/como-funciona`, `/blog`, `/sitemap.xml`, etc.) são liberadas em `isPublicRoute`.
  - O layout do painel autenticado valida a sessão no servidor como defesa em profundidade com `redirect("/login")`.
- **Isolamento Multi-Tenant e Prevenção a IDOR (`src/lib/workspace.ts`)**:
  - `getSessionWorkspaceId` lança `UnauthorizedWorkspaceError` (`status: 401`) em produção caso não haja usuário autenticado, extinguindo o fallback silencioso para `DEFAULT_WORKSPACE_ID`.
  - `getAuthenticatedWorkspace` retorna `null` de forma segura na ausência de sessão.
  - Todas as consultas ao Prisma filtram obrigatoriamente por `where: { id, workspaceId }`.
- **Rate Limiting e Anti-Brute Force (`src/lib/security/rate-limit.ts`)**:
  - Limitação sliding-window em memória sem dependência de Redis ou infraestrutura externa.
  - Endpoints de OTP (`/api/auth/verify-code`, `/api/auth/forgot-password/reset`, `/api/auth/register`) bloqueiam na 5ª tentativa incorreta por 15 minutos (HTTP 429), deletam o `VerificationToken` no banco de dados e gravam o evento no `SystemErrorLog` (`module: "AUTH"`).
- **Webhooks com Política Fail-Closed (`src/lib/payments/asaas.ts`, `/api/webhooks/asaas`)**:
  - A validação do cabeçalho `asaas-access-token` exige que `ASAAS_WEBHOOK_TOKEN` esteja configurado no servidor. Se a variável estiver ausente ou o token diferir, a requisição é rejeitada com HTTP 401 (*Fail-Closed*) e registrada em `SystemErrorLog`.
- **Sanitização contra Stored XSS (`src/lib/security/sanitize-html.ts`)**:
  - Função `sanitizeHtml` remove tags `<script>`, `<iframe>`, `<object>`, `<embed>`, handlers inline de JavaScript (`onerror`, `onload`, `onclick`, etc.), e esquemas maliciosos `javascript:` / `data:text/html`.
  - Preserva tags semânticas editoriais e data URIs seguros de imagem (`data:image/...;base64`).
  - Aplicada no editor de artigos, no gerenciador de blocos e na persistência de artigos.
- **Proteção Anti-SSRF em RSS e Scraper (`src/lib/affiliate/ssrf.ts`, `src/lib/rss.ts`, `src/lib/scraper.ts`, `/api/sources`)**:
  - Função `validateSafeRemoteUrl` valida protocolo (apenas HTTP/HTTPS), proíbe credenciais na URL (`user:pass`), resolve o DNS e bloqueia loopback (`127.0.0.1`, `::1`), `localhost`, link-local (`169.254.169.254`), e faixas privadas RFC 1918 antes de qualquer requisição externa.
- **Security Headers (`next.config.ts`)**:
  - Cabeçalhos `Content-Security-Policy`, `Strict-Transport-Security` (com preload), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` configurados globalmente.
- **Mascaramento Seguro de Erros e Higienização de Logs (`src/lib/errors/service.ts`)**:
  - `isInternalInfrastructureError` e `getSafeClientErrorMessage` asseguram que nomes de tabelas, constraints e queries do Prisma/PostgreSQL nunca vazem para o cliente.
  - Logs de console com PII de clientes (nomes, e-mails) e códigos OTP são suprimidos em ambiente de produção.


# Phase 41 — Performance e Escalabilidade SaaS Multi-Tenant (Auditoria dos 8 Pilares)

- **Pilar 1: Banco de Dados (Índices Compostos Multi-Tenant + Pool)**:
  - 14 índices compostos multi-tenant foram adicionados no `prisma/schema.prisma` cobrindo `Source`, `Article`, `Product`, `ProductOffer`, `Invoice`, `SystemErrorLog` e `PlanHistory`, iniciando sempre pela chave de isolamento (`workspaceId`) combinada com as colunas de filtragem e ordenação frequentes (`status`, `createdAt DESC`, `processedAt`, `categoryId`, etc.).
  - Pool de conexões do PostgreSQL (`src/lib/prisma.ts`) configurado com `idleTimeoutMillis: 15000` (15s) e `max: 2` conexões por container serverless, evitando reconexões TCP/TLS excessivas e prevenindo exaustão de conexões no banco.
- **Pilar 2: Queries (Paginação Obrigatória, Seleção Explícita e Zero N+1)**:
  - Rotas de listagem (`/api/articles`, `/api/billing/invoices`) possuem limites máximos travados no backend (`take <= 100`) e projeções `select` explícitas omitindo texto e HTML pesado (`content`, `originalContent`, `canonicalContent`) por padrão.
  - Eliminação de queries N+1:
    - `/api/backoffice/companies`: contagens de artigos e fontes no mês calculadas via `prisma.article.groupBy` e `prisma.source.groupBy` (2 queries no total em vez de $2N$).
    - `src/lib/rss.ts`: inclusão prévia de `wordpressSiteSources` no `findMany` de fontes e filtragem de `existingArticles` por `workspaceId`.
    - `src/lib/wordpress.ts` e `/api/wordpress/sites/[id]/categories/sync`: sincronização de categorias em lote único com `prisma.$transaction`.
    - `src/lib/affiliate/analytics-service.ts`: trava de segurança `take: 5000` em cliques para proteção do heap do Node.js.
    - `src/lib/publisher/publication-sync.ts`: busca por produtos dependentes via filtro SQL no banco (`OR: [{ canonicalContent: { string_contains: productId } }, { content: { contains: productId } }]`) em vez de carregar todos os JSONs em memória.
- **Pilar 3: Assincronismo (Desacoplamento Pós-Resposta)**:
  - Tarefas secundárias lentas como varredura de dependências para republicação em `src/lib/affiliate/offer-service.ts` são agendadas de forma não-bloqueante utilizando `after()` do `next/server` com fallback assíncrono seguro fora do ciclo da requisição HTTP.
- **Pilar 4: Integrações (Timeouts Estritos + Paralelismo com `Promise.all`)**:
  - `AbortSignal.timeout(...)` configurado em todas as integrações externas: Asaas (15s), WordPress REST/Mídia (15s/20s/25s), WooCommerce REST (20s), OpenAI (45s/10s), Gemini (45s/10s), Anthropic (45s/10s), OpenAI-Compatible (45s/10s), DALL-E (45s/20s) e ViaCEP.
  - SmtpAdapter configurado com `connectionTimeout: 10000`, `greetingTimeout: 10000` e `socketTimeout: 15000`.
  - Operações concorrentes independentes paralelizadas com `Promise.all` e `Promise.allSettled`: checagens de limites diários e mensais em `/api/articles/[id]/process-ai`, geração de artigo LLM + processamento de imagem Sharp em `src/lib/ai.ts`, resolução de tags WordPress, e refresh de múltiplas ofertas em `ProductRefreshService`.
- **Pilar 5: IA (Streaming de Respostas e Progresso SSE)**:
  - `POST /api/articles/[id]/process-ai` suporta Server-Sent Events (`ReadableStream` / `text/event-stream`) via query param `?stream=1` ou header `Accept: text/event-stream`, emitindo eventos tipados (`AiProgressEvent`) em tempo real (`loading`, `scraping`, `generating`, `saving`, `done`) sem quebrar a compatibilidade de retorno JSON tradicional.
- **Pilar 6: Frontend State (Deduplicação e Optimistic UI)**:
  - `src/components/affiliate/affiliate-block-manager.tsx` utiliza `attemptedProductIdsRef = useRef<Set<string>>` para rastrear IDs inexistentes e suprimir chamadas repetidas a cada tecla digitada no editor de artigos.
  - `src/components/affiliate/offer-list.tsx` implementa *Optimistic UI* na exclusão de ofertas, removendo o card imediatamente da interface e realizando rollback visual caso a API retorne erro.
- **Pilar 7: Inputs (Debounce em Buscas e Filtros)**:
  - Hook reutilizável `src/hooks/use-debounce.ts` (`useDebounce<T>(value, delay = 400)`).
  - Aplicado em todos os campos de busca e filtros digitáveis do frontend (`ProductList`, `CompanyList`, `ErrorLogsViewer`, `RssPublishingQueue`), eliminando rajadas de requisições por digitação.
- **Pilar 8: Infraestrutura e Rede (`next.config.ts`)**:
  - Configurados `compress: true`, `poweredByHeader: false` e `experimental.optimizePackageImports` (`lucide-react`, `framer-motion`).
  - Cache imutável `Cache-Control: public, max-age=31536000, immutable` aplicado para assets dinâmicos em `/modified-images/:path*`.


# Phase 42 — Transcrição Multimídia (YouTube, Instagram, Áudio MP3/Voz) e UX Mobile-First

- **Arquitetura em Cascata Livre de Binários Externos**:
  - Não utiliza `yt-dlp`, `ffmpeg` ou `child_process`, preservando compatibilidade serverless/Vercel.
  - `src/lib/media/url-parser.ts` restringe domínios à allow-list oficial (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `instagram.com`, `www.instagram.com`) combinada com `validateSafeRemoteUrl` contra SSRF.
  - YouTube (`src/lib/media/youtube-extractor.ts`): extrai `INNERTUBE_API_KEY` da página `watch`, consulta `youtubei/v1/player?key=...` com clientes `ANDROID` (`20.10.38`) e `IOS` (`20.10.4`) para evitar bloqueio POT no `timedtext` web, fazendo fallback para tracks HTML + `SUPADATA_API_KEY` opcional + descrição; se não houver legenda, `POST /api/articles/transcribe` recorre a `transcribeYouTubeUrlWithGemini` (`fileData.fileUri`) enviando a chave via header `x-goog-api-key`.
  - Instagram (`src/lib/media/instagram-extractor.ts`): tenta `/p/{shortcode}/embed/captioned/` (legenda + stream `.mp4` em CDN validado contra SSRF até 25MB) + meta tags HTML + `SUPADATA_API_KEY`; na rota `/api/articles/transcribe`, thumbnails do CDN do Instagram são convertidas server-side via Sharp em Data URI (`tryConvertRemoteThumbnailToDataUri`) para evitar bloqueio `Cross-Origin-Resource-Policy: same-origin` e expiração de assinatura.
- **Validação Binária, Aba Dedicada Áudio & Vídeo e Transcrição Multi-Provider (`src/lib/ai/transcription.ts`, `/api/ai/transcription/config`)**:
  - `validateAudioBuffer` valida tamanho (`128B` a `25MB`), extensões/MIME permitidos e Magic Bytes (`ID3`/sync frame para MP3, `ftyp` para M4A/MP4, `OggS` para OGG/Opus, `RIFF/WAVE` para WAV, `0x1A45DFA3` para WebM), descartando qualquer nome de arquivo do usuário com UUID aleatório.
  - Configuração dedicada em `transcriptionSettings` com UI na aba **Áudio & Vídeo (Transcrição)** em `/settings/ai` (`/api/ai/transcription/config` e `/api/ai/transcription/test`), seguindo o mesmo padrão de herança da IA de Imagens: checkbox *Reaproveitar a mesma chave da IA de Texto* (`useSameKeyAsTextAi`) ou chave dedicada criptografada com AES-256-GCM para **Groq Whisper**, **Google Gemini Multimodal**, **OpenAI Whisper** ou **OpenRouter Multimodal** (`input_audio`), além de campo opcional criptografado para `supadataApiKey`.
- **Headers de Navegador para Gravação de Voz & Áudio Local (`next.config.ts`)**:
  - `Permissions-Policy` ajustado de `microphone=()` para `microphone=(self)` (mantendo `camera=()`) e `Content-Security-Policy` recebeu `media-src 'self' blob: data:` para viabilizar `MediaRecorder API` e pré-escuta `<audio controls src={blobUrl}>` no celular.
- **Modo Resumo (`SUMMARY`) & Pipeline Map-Reduce para Transcrições Longas (`src/lib/ai/chunking.ts`, `src/lib/ai/long-content-pipeline.ts`)**:
  - `CompletionLevel` inclui `"SUMMARY"` com seleção de tamanho `SummaryLength` (`SHORT` 350–500w, `MEDIUM` 650–900w, `LONG` 1.000–1.500w), sempre formatado em HTML editorial.
  - Em `ManualArticleCreator`, **Título**, **Site WordPress** e **Categoria** ficam posicionados antes das abas *Texto / YouTube / Áudio*.
  - Textos acima de `6.500` caracteres (`LONG_CONTENT_CHAR_THRESHOLD`) fora do modo `FORMAT_ONLY` acionam automaticamente `generateLongArticleWithMapReduce` em `src/lib/ai.ts`: Chunking Semântico com overlap ~10% → Map paralelo (`concurrency = 3` com retry backoff) → Reduce Hierárquico (lotes de 5) → Planejamento Editorial + Redação HTML → Validação de Cobertura e Fidelidade, com timeout dos provedores elevado para `120s` e payload máximo em `/api/articles/manual` ampliado para `500.000` caracteres.




# Phase 43. Seleção Mensal/Anual na Landing Page e Cupons por Ciclo de Cobrança

## Vitrine de Planos (`PricingCarousel` e `UpgradePage`)
- `PricingCarousel` (`src/components/landing/pricing-carousel.tsx`), reutilizado em `/` e `/demonstracao`, possui abas interativas **Mensal / Anual**.
- No modo **Anual**, planos pagos exibem o valor anual (`/ano`) calculado a partir de `monthlyPrice` e `annualDiscountPercent`, seguido imediatamente abaixo pelo valor mensal equivalente (`Equivale a R$ XX,XX/mês`) e selo de economia, enviando `&cycle=yearly` para `/register`.
- A tela `/settings/billing/upgrade` segue o mesmo padrão, exibindo o equivalente mensal abaixo do valor anual e sincronizando o cupom aplicado ao alternar entre Mensal e Anual.

## Cupons Restritos por Ciclo (`Coupon.billingCycle`)
- Enum `CouponBillingCycle` (`MONTHLY`, `YEARLY`, `BOTH`) no campo `Coupon.billingCycle` com `@default(BOTH)` para retrocompatibilidade.
- `CouponService.validateCouponForTarget` valida estritamente o ciclo de pagamento (`YEARLY_CYCLE_ONLY` / `MONTHLY_CYCLE_ONLY`), registra rejeições em `SystemErrorLog` (`module: "BILLING"`) e calcula o desconto sobre `calculateAnnualPlanPrice(monthlyPrice, annualDiscountPercent)` quando `billingCycle === "YEARLY"`.
- No Backoffice (`/backoffice/coupons`), a validação de sanidade financeira e o simulador em tempo real respeitam o ciclo escolhido (`MONTHLY`, `YEARLY` ou `BOTH`).


# Política Permanente de Migrations Prisma & Segurança de Produção

- **Migration versionada obrigatória**: Toda alteração em `prisma/schema.prisma` (tabelas, colunas, enums, índices, constraints ou FKs) deve gerar e versionar um arquivo `prisma/migrations/<timestamp>_<descricao>/migration.sql`. Nunca concluir tasks usando apenas `npx prisma db push`.
- **Produção protegida (`.env` aponta para `newssite` em produção)**:
  - Aplicar schema em produção exclusivamente via `npx prisma migrate deploy`.
  - **Proibido** rodar `npx prisma db seed`, `npm run db:seed`, `npx prisma migrate dev`, `npx prisma db push` ou `npx prisma migrate reset` contra produção.
  - Sempre validar zero drift após qualquer mudança com `npx prisma migrate status` e `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` (`0` = sem divergências).
- **Histórico legado pré-2026-10**: As 14 tabelas/8 enums iniciais de Afiliados e Billing Asaas foram criadas originalmente via `db push` antes de 2026-10-06 e já existem em produção, mas não constam nas 15 migrations antigas; a migration `20261121164000_add_woocommerce_coupons_plan_history_antifraud_and_indexes` consolidou e aplicou todo o delta das Phases 37–43 em produção.


## Phase 44 — Autopostagem RSS, Agendamento Manual e Atualização de Posts Publicados (2026-12-17)
- **Features de Automação por Plano (`src/lib/billing-constants.ts` / `src/lib/billing.ts`)**:
  - `scheduled_publishing` (`BOOLEAN`), `auto_post_enabled` (`BOOLEAN`), `auto_post_max_schedules_per_day` (`QUANTITY`, clamp servidor 1..5) e `auto_post_max_posts_per_run` (`QUANTITY`, clamp servidor 1..5, teto 25/dia).
  - No Backoffice (`PlanManager`), os campos de quantidade de Autopostagem só aparecem quando o checkbox de Autopostagem é marcado, respeitando sempre o teto `maxDailyArticles` do plano em tempo de execução.
- **Atualização de Matéria Já Publicada (`src/lib/wordpress.ts`)**:
  - `publishArticleToWordPress` detecta `article.wordpressPostId && !options?.forceNewPost` e chama `POST /wp-json/wp/v2/posts/{wordpressPostId}` (modo UPDATE), sincronizando título, HTML, resumo, categoria, tags, imagem destacada, imagens inline e Yoast SEO sem duplicar posts, persistindo `wordpressPostUrl`. Se o WordPress retornar `404`, lança `WordPressPublishError` com código `WORDPRESS_POST_NOT_FOUND`.
- **Agendamento Manual (`src/lib/automation/scheduled-publishing-service.ts`)**:
  - Gerenciado no GeraFeed (`status: SCHEDULED`, `scheduledAt`, `publishingLockAt` com lock otimista de 5 min e até 3 tentativas), evitando o bug *Missed Schedule* do WordPress.
- **Autopostagem RSS (`src/lib/automation/auto-post-service.ts`)**:
  - Idempotência garantida no PostgreSQL pela constraint única `(configId, runDate, slotTime)` em `AutoPostRun`. Intercala candidatos novos entre feeds (round-robin) e pula notícias com baixa relevância quando configurado.
- **Disparo Serverless (Vercel Hobby + Cloudflare Workers Cron Trigger)**:
  - `GET / POST /api/cron/automation` (`maxDuration = 300`, orçamento seguro de 200s) protegido em modo Fail-Closed por `CRON_SECRET` via `crypto.timingSafeEqual`.
  - Worker ultraleve em `cloudflare/cron-worker/` (`*/5 * * * *`) sem necessidade de `vercel.json` com cron frequente.

## Invariante Multi-Tenant de `Article.originalUrl` (2026-12-17)
- `Article.originalUrl` usa unicidade composta por workspace (`@@unique([workspaceId, originalUrl])`, índice `Article_workspaceId_originalUrl_key`, migration `20261217123000_article_unique_original_url_per_workspace`), nunca `@unique` global.
- `processRssSources` (`src/lib/rss.ts`) e `AutoPostService` (`src/lib/automation/auto-post-service.ts`) tratam `P2002` em `prisma.article.create` como duplicata concorrente a ignorar, e `processRssSources` deduplica também entre fontes dentro da mesma execução via `processedUrlsInRun`.
- **Múltiplas Rotinas de Autopostagem por Workspace (2026-12-26)**: `AutoPostConfig` passou a ser `1:N` com `Workspace` (campo `name`, migration `20261226204000_phase44_multi_autopost_configs`). Os limites `auto_post_max_schedules_per_day` e `auto_post_max_posts_per_run * schedules` são validados no servidor somando todas as rotinas **ativas** do workspace.

## Pipeline de Compressão de Imagens Vercel-Safe (2026-12-29)
- Motor central em `src/lib/imageProcessor.ts`: `optimizeImageBuffer` e `optimizeImageDataUri` (`DEFAULT_MAX_IMAGE_WIDTH = 1280`, `DEFAULT_IMAGE_TARGET_BYTES = 280 * 1024`, WebP com qualidades adaptativas `82 → 72 → 62` ou JPEG `mozjpeg`, sempre sem `.withMetadata()`).
- `ImageGenerationService.generateImage` (`src/lib/images/service.ts`) otimiza a saída de todos os provedores de IA para WebP; `OpenAiDalleAdapter` pede `output_format: "webp"` e `output_compression: 82` para `gpt-image-*` / `chatgpt-image-*`.
- `processAndStoreImage` e `POST /api/images/upload` retornam Data URIs WebP otimizados.
- `uploadMediaToWordPressWithUrl` (`src/lib/wordpress.ts`) envia WebP para o WordPress (preservando GIFs) com fallback automático para JPEG se o servidor WordPress rejeitar WebP.
- `compressImageFileForUpload` (`src/lib/client-image-compress.ts`) pré-comprime fotos > 1,5 MB no navegador antes do upload para evitar o limite de 4,5 MB da Vercel (usado em `articles/[id]/page.tsx` e `manual-article-creator.tsx`).
