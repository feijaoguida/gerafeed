# AGENTS.md. News Curator

## Fonte de verdade

O repositório é a fonte de verdade. Antes de alterar código:

1. Leia `AGENTS.md`.
2. Leia `SPEC.md`.
3. Leia `MEMORY.md`.
4. Leia `PROGRESS.md`.
5. Leia a task atual.
6. Leia `docs/decisions.md` quando houver mudança arquitetural.
7. Inspecione a implementação atual antes de criar ou alterar abstrações.

## Autorização — Phase 30

Em 2026-10-02, o usuário autorizou implementar as tasks 247–254 em sequência,
uma por vez, executando testes e atualizando o harness. Não publicar em produção.
Essa autorização substitui o gate anterior de documentação apenas.

## Harness

Uma task por vez.

Fluxo obrigatório:

```text
Contexto
→ Task
→ Implementação
→ Definition of Done
→ Validation
→ Evidence
→ PROGRESS
→ MEMORY/decisions quando necessário
```

Não declarar uma task como DONE apenas porque o código compila.

## Multi-tenant

Todas as entidades de domínio pertencem a um Workspace quando aplicável.

Toda query deve validar `workspaceId`.

Nunca confiar em um ID enviado pelo client sem confirmar que o recurso pertence ao Workspace autorizado.

No Backoffice, o SuperAdmin pode selecionar outro Workspace, mas essa seleção precisa ser explícita e validada no servidor.

## WordPress

Na nova arquitetura, WordPress configurado pelo usuário é uma entidade `WordPressSite`.

Não tratar a antiga chave `wordpressConnection` como único site depois da migração.

Application Password continua criptografada.

## Feeds

`Source` é global ao Workspace.

A relação com WordPress é N:N através da entidade de associação.

Nunca copiar o mesmo Feed para tabelas diferentes apenas para criar associação.

## Prompt

A resolução de prompt deve ficar centralizada em um serviço/função.

Precedência definida pela SPEC:

```text
Feed ↔ WordPress override
→ Feed default
→ WordPress default
→ Workspace default
```

Não duplicar essa regra no frontend.

## Backoffice

A área `/backoffice` é independente da UI funcional, mas usa o mesmo domínio.

Somente `User.isSuperAdmin === true` pode acessar.

Não confiar apenas em middleware/client-side para proteger dados. APIs e Server Actions também devem verificar SuperAdmin.

## Secrets

Nunca retornar API keys, Application Passwords ou outros secrets descriptografados, mesmo para SuperAdmin.

Para trocar um secret, aceitar uma nova credencial e criptografar server-side.

## Planos e Features

Reutilizar BillingService e modelos existentes sempre que possível.

Não duplicar cálculo de limites no Backoffice.

## Banco de Dados e Migrations Prisma (OBRIGATÓRIO)

- Toda alteração em `prisma/schema.prisma` (tabelas, colunas, enums, índices, constraints ou foreign keys) **exige** a criação e o versionamento de uma migration em `prisma/migrations/<timestamp>_<descricao>/migration.sql`.
- **Proibido** concluir qualquer task ou fase usando apenas `npx prisma db push` como entrega final.
- Em desenvolvimento local: gerar migration com `npx prisma migrate dev --name <descricao>` (ou via `prisma migrate diff` com SQL aditivo e idempotente utilizando `IF NOT EXISTS` / `DO $$` quando aplicável).
- Em produção: aplicar alterações **exclusivamente** via `npx prisma migrate deploy`. **Nunca** executar `prisma migrate dev`, `prisma db push`, `prisma migrate reset` ou `prisma db seed` (`npm run db:seed`) em ambiente de produção.
- Toda task que alterar o schema deve validar zero drift com `npx prisma migrate status` e `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` (código de saída `0`).

## Definition of Done

Todos os critérios da task devem ser atendidos.

Obrigatório quando aplicável:
- se `prisma/schema.prisma` foi alterado: migration versionada em `prisma/migrations/`, `npx prisma migrate status` sem pendências, `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` = `0` e `npx prisma generate` PASS
- TypeScript PASS
- Lint PASS
- testes PASS
- Build PASS
- validação de autorização
- evidências registradas

## Discovered Work

Se surgir algo fora da task:

```text
## Discovered Work
Descrição:
Motivo:
Impacto:
```

Não implementar automaticamente.

# Affiliate Platform. Regras adicionais a partir da Phase 10

## Fonte da verdade
O GeraFeed é a fonte da verdade para catálogo, ofertas, links afiliados, prompts, conteúdo canônico, publicações e tracking. WordPress é somente um destino/publicador.

## Pré-condições Mercado Livre
No MVP assumir que a conta de afiliado e os canais/sites já estão configurados e validados externamente pelo usuário. Não criar fluxo de aprovação do canal, não guardar login Mercado Livre e não automatizar o Portal do Afiliado.

## Fluxo de curadoria
```text
Mercado Livre → usuário escolhe produto → gera affiliateUrl → cola no GeraFeed → resolver seguro → importar dados → preview → confirmar → Product + ProductOffer
```

## Affiliate URL
`affiliateUrl` é a entrada principal. Não exigir `originalUrl` quando ela puder ser derivada.

## Importação
A importação é best-effort. Nunca inventar dados ausentes. Pode retornar `COMPLETE`, `PARTIAL` ou `FAILED`. Em PARTIAL, permitir complemento manual.

## SSRF
Qualquer URL fornecida pelo usuário e buscada pelo servidor deve passar por proteção SSRF: somente http/https, allowlist por provider, bloqueio de localhost/redes privadas/link-local, validação de DNS/IP e de todos os redirects, limite de redirects, timeout e tamanho, sem encaminhar cookies ou Authorization.

## Deduplicação
Priorizar `workspaceId + affiliateProgramId + externalProductId`. Também normalizar e comparar `affiliateUrl` e `resolvedUrl`. Nunca criar duplicata silenciosamente.

## AffiliateProvider
O provider deve encapsular `validateAffiliateUrl`, `resolveAffiliateUrl`, `fetchProductMetadata` e capabilities. Mercado Livre é o primeiro provider.

## Conteúdo Affiliate
IA recebe Product/ProductOffer estruturados. Não inventar produto, preço, seller, specs, desconto, disponibilidade ou experiência de teste físico.

## Links e publicação
`affiliateUrl` pertence a ProductOffer. Não espalhar link no conteúdo canônico. Renderer resolve a oferta no publish e marca links comerciais com `rel="sponsored"` (podendo combinar `nofollow`).

## Planos
Usar entitlement/feature, nunca nome do plano: `AFFILIATE_MODULE`, `AFFILIATE_ANALYTICS`, `AFFILIATE_MAX_PRODUCTS`, `AFFILIATE_MAX_PROGRAMS`.

## Métricas
`AffiliateClick` mede clique. Não chamar clique de venda, conversão ou comissão.

# Phase 17+. Regras adicionais

## Dados Source x Editorial
Dados importados do marketplace não podem sobrescrever silenciosamente dados editoriais.

Source/marketplace:
- sourceDescription
- sourceSpecs
- marketplaceCategoryId/name
- sourceRating/sourceReviewCount
- review samples
- seller/preço snapshot

Editorial:
- description
- specs
- pros
- cons
- rating
- ProductCategory interna

Refresh preserva dados editoriais. Ação source → editorial deve ser explícita.

## Reviews
Importar no máximo 5 amostras públicas quando suportado. Não armazenar identidade de comprador sem necessidade. Tratar como amostras qualitativas, não estatística.

## Fontes externas do produto
URLs relacionadas usam Safe Fetch com SSRF protection, extração legível e resumo por IA. Não persistir artigo integral sem necessidade.

## Central de Publicação
Dashboard é informativo. Operações ficam em `Publicar Posts`, com dois fluxos: RSS/Notícias e Afiliados.

## RSS monetizado
IA pode sugerir produtos do catálogo, mas somente IDs fornecidos, com aprovação humana. Link afiliado não fica hardcoded no conteúdo; usar placement estruturado e resolver oferta no publish.

## Regras por tipo Affiliate
PRODUCT_REVIEW = exatamente 1 produto. COMPARISON = mínimo 2. BEST_PRODUCTS e BUYING_GUIDE usam regras centrais de seleção/categoria definidas no template.

## Prompts Affiliate globais
A partir da Phase 19, PromptTemplate Affiliate é global e editável somente no Backoffice por SuperAdmin. Isso substitui override Affiliate por Workspace. Usuário comum escolhe template e inputs, não edita system/user prompt.

# Phase 20+. Billing Asaas Production Ready

## Responsabilidade

O GeraFeed é a fonte da verdade para:
- plano contratado;
- ciclo mensal/anual;
- preço contratado;
- desconto anual contratado;
- estado de acesso;
- histórico de cobranças/pagamentos;
- limites e entitlements.

O Asaas é o gateway responsável por:
- Customer;
- Subscription;
- Payment;
- Hosted Checkout quando aplicável;
- meios de pagamento;
- eventos financeiros.

Não transformar status do Asaas diretamente em regra de acesso sem passar pelo domínio/BillingService.

## Gateway Abstraction

Toda chamada ao Asaas deve passar pelo `PaymentProvider`/`AsaasProvider` ou serviços de infraestrutura do provider.

Nunca espalhar `fetch("https://api.asaas...")` em componentes, services de domínio ou Route Handlers.

O domínio trabalha com tipos internos.

## Plan Pricing

Plan deve suportar:
- monthlyPrice;
- annualDiscountPercent.

O preço anual é calculado no GeraFeed:

```text
annualBase = monthlyPrice * 12
annualAmount = annualBase * (1 - annualDiscountPercent / 100)
```

Usar Decimal/arredondamento monetário explícito.

Nunca usar `number` de ponto flutuante como fonte de verdade para cálculo financeiro.

## Snapshot contratual

Subscription deve persistir snapshot da contratação.

Mudança futura no Plan não altera silenciosamente assinatura existente.

Guardar, no mínimo:
- amount;
- billingCycle;
- annualDiscountPercentSnapshot;
- planName/planId conforme schema existente;
- providerSubscriptionId.

## Sem fidelidade

"Sem fidelidade" significa:
- usuário pode cancelar renovação;
- cancelamento impede cobranças futuras;
- acesso já pago permanece até `currentPeriodEnd`;
- mensal e anual seguem a mesma regra.

Não implementar reembolso pró-rata automático nesta fase.

## Dados financeiros

Nunca persistir:
- número completo do cartão;
- CVV;
- validade;
- token de cartão se não for estritamente necessário ao fluxo escolhido.

Preferir Hosted Checkout do Asaas para cartão.

Dados cadastrais de cobrança podem ser persistidos com minimização:
- nome;
- CPF/CNPJ;
- email;
- telefone;
- endereço necessário;
- asaasCustomerId.

## Formas de pagamento

Domínio pode representar:
- CREDIT_CARD;
- BOLETO;
- PIX.

A implementação do Asaas deve consultar capabilities/contratos validados em sandbox.

Não habilitar comportamento não validado só porque um enum existe.

Para Pix recorrente tradicional, registrar a divergência atual da documentação e validar no sandbox antes de habilitar diretamente.

Pix Automático é outro produto/fluxo e fica fora desta fase, salvo decisão explícita posterior.

## Checkout

Callback/redirect de Checkout nunca confirma pagamento.

Somente Webhook/reconciliação do provider altera estado financeiro para pago/confirmado.

## Webhooks

Obrigatório:
- validar `asaas-access-token`;
- token de webhook diferente da API Key;
- idempotência por `event.id`;
- payload tolerante a campos novos;
- não depender da ordem de eventos;
- retornar 2xx para evento já processado;
- não logar payload sensível integralmente.

Como o MVP roda sem fila, o handler deve ser curto, transacional e idempotente.

## Payment versus Subscription

Asaas Subscription agenda cobranças.

Quem é pago é o Payment/Invoice.

Não marcar uma Subscription como "paga".

Acesso deve considerar:
- Subscription local;
- período contratado;
- estado do pagamento relevante;
- grace period.

## PAYMENT_CONFIRMED e PAYMENT_RECEIVED

`PAYMENT_CONFIRMED` significa pagamento confirmado, mesmo que o saldo ainda não esteja disponível.

`PAYMENT_RECEIVED` representa recebimento/liquidação.

O GeraFeed pode liberar acesso a partir da confirmação conforme a política interna.

Não esperar liquidação financeira para liberar um cliente que já teve pagamento confirmado.

## Inadimplência

Não bloquear de forma instantânea apenas porque um pagamento venceu.

Usar grace period configurável.

Default inicial sugerido:
`BILLING_GRACE_PERIOD_DAYS=3`.

Após grace period:
- Subscription local pode ir para SUSPENDED;
- BillingService bloqueia features pagas.

## Reconciliation

Webhook é primário.

Também deve existir sincronização/reconciliação manual no Backoffice para recuperar divergências.

Não criar Cron nesta fase.

## PII

Dados cadastrais de cobrança são PII.

- não logar CPF/CNPJ completo;
- não expor em telas sem necessidade;
- Backoffice somente SuperAdmin;
- cliente vê apenas dados do próprio Workspace.

## Definition of Done

Toda task Billing exige, quando aplicável:
- tenant isolation;
- authorization;
- idempotência;
- gateway abstraction;
- TypeScript PASS;
- Lint PASS;
- Tests PASS;
- Build PASS;
- Evidence.


# Phase 28+. Regras adicionais de SEO e Measurement

## Fonte de verdade SEO

O código e a configuração pública do GeraFeed são a fonte de verdade para:

- metadata;
- canonicals;
- sitemap;
- robots;
- structured data;
- instrumentação GTM/dataLayer.

Search Console e GA4 são ferramentas externas de observação. Não codificar suposições de status de indexação ou métricas dentro do domínio.

## Indexação

Rotas autenticadas, administrativas e de conta não são páginas de aquisição.

Não inserir rotas privadas no sitemap.

`robots.txt` não é segurança.

Quando uma página HTML pública precisa sair do índice, usar diretiva `noindex` apropriada. Não bloquear a leitura dessa diretiva por acidente antes de validar o estado.

## Metadata

Toda landing page indexável deve possuir title, description e canonical próprios.

Não herdar title comercial da home em login/register.

Não duplicar a mesma intenção de busca em várias páginas quase iguais.

## Structured Data

Nunca fabricar:

- review;
- aggregateRating;
- número de clientes;
- preço;
- desconto;
- estatística;
- autor;

Structured data deve representar o conteúdo visível e fatos reais.

## Analytics

GTM é a camada de deployment de tags desta fase.

GA4 deve ser configurado dentro do GTM. Não instalar GA4 novamente via gtag direto se GTM já o entrega.

Nunca enviar PII para dataLayer/GA4:

- email;
- nome;
- CPF/CNPJ;
- userId;
- workspaceId;
- secrets;
- corpo de artigos;
- URLs privadas.

Callback de checkout não é pagamento confirmado.

## Consentimento

Preferências devem ser acessíveis, reversíveis e sem dark pattern.

Não declarar conformidade jurídica absoluta no código ou UI.

## Conteúdo e posicionamento

Preferir "curadoria editorial assistida por IA" a promessas de "anti-plágio".

Não afirmar que transformação de imagem elimina direito autoral.

Não publicar conteúdo SEO superficial só para preencher calendário.

## Design System

Toda nova página pública reutiliza os tokens, primitivas e padrões oficiais do GeraFeed.

Não criar uma segunda biblioteca de UI para o blog ou landing pages.

## Harness

Uma task por vez. Discovered Work fora do escopo deve ser registrado e não implementado automaticamente.

# Phase 29. Regras de Funil de Aquisição, E-mail e Checkout

## Camada de E-mail
- O envio de e-mails transacionais é centralizado em `src/lib/mail/`.
- Nunca acoplar chamadas diretas da SDK de terceiros nas telas ou rotas sem passar pelo `EmailAdapter`.
- O chaveamento por `EMAIL_PROVIDER="resend" | "smtp" | "mock"` é obrigatório.
- Em desenvolvimento local sem credenciais configuradas, o fallback `mock` deve exibir o código no console para não interromper testes.

## Confirmação de E-mail e OTP
- O código de verificação é numérico de 6 dígitos gerado com criptografia segura.
- O tempo de expiração é de 15 minutos na tabela `VerificationToken`.
- O usuário deve inserir o código na mesma tela de cadastro (inline), sem necessidade de abrir nova aba ou clicar em links externos.
- Nenhuma conta pode ser ativada ou criada sem a validação do token no servidor.

## Senhas e Credenciais
- Senhas são armazenadas como hash seguro com SALT rounds = 10 (`bcryptjs`) em `User.passwordHash`.
- Senhas em texto plano nunca são persistidas nem retornadas em responses de API.
- O login de credenciais em `src/auth.ts` obrigatoriamente valida o hash com `bcrypt.compare`.

## Onboarding de Checkout Asaas
- A escolha do plano na Home (`PricingCarousel`) deve propagar `plan` e `cycle` para `/register`.
- O plano gratuito segue diretamente para `/dashboard`.
- Planos pagos exigem o preenchimento de dados fiscais (`BillingProfile`: CPF/CNPJ, Telefone, Endereço com CEP) e acionam `/api/billing/checkout`, redirecionando para a fatura oficial hospedada do Asaas.
- Nenhuma informação de cartão de crédito/CVV trafega pela nossa aplicação.

# Phase 39. Regras de Cupons de Desconto, Ciclos Promocionais no Asaas, Histórico de Planos e Anti-Fraude de Sites

## Cupons de Desconto e Precificação Server-Side
- Todo cálculo de desconto de cupom (`PERCENTAGE`, `FIXED_DISCOUNT`, `FIXED_PRICE`) é executado **exclusivamente no servidor** com `Prisma.Decimal`. Nunca confiar em valores calculados pelo client.
- Validar sempre: existência do cupom, `active === true`, `validUntil` não expirado, `maxUses` global, `maxUsesPerWorkspace`, compatibilidade com o `Plan` (`CouponPlan`) e elegibilidade do `customerType` (`NEW` na criação de conta / 1ª assinatura vs `BASE` em Plano & Cobrança vs `BOTH`).

## Ciclos Promocionais Temporários no Asaas
- Para cupons com `durationMonths > 0` (ex.: 3 primeiros meses por R$ 19,90 e demais por R$ 89,90):
  - Enviar ao Asaas (`POST /v3/subscriptions` ou `PUT /v3/subscriptions/{id}` com `updatePendingPayments: true`) o valor promocional (`discountedAmount`) durante os primeiros $N$ ciclos.
  - Controlar `discountCyclesUsed` de forma idempotente por `providerPaymentId` no Webhook `/api/webhooks/asaas` e em `BillingService.syncWorkspaceWithGateway`.
  - Assim que `discountCyclesUsed >= discountDurationMonths` (ou caso a $(N+1)$-ésima cobrança seja gerada), chamar `PUT /v3/subscriptions/{id}` no Asaas com `{ value: originalPlanAmount, updatePendingPayments: true }` para restaurar o valor cheio do plano nas cobranças seguintes.
  - Não utilizar Cron externo para essa transição.

## Histórico de Planos e Anti-Fraude de Cadastro de Sites
- Toda alteração de plano, aplicação de cupom ou transição de ciclo promocional deve gravar um registro imutável em `PlanHistory`.
- Todo cadastro de site (em `/api/auth/register` e `/api/wordpress/sites`) deve normalizar o domínio e verificar `SiteRegistrationHistory`:
  - **1ª conta distinta**: permitido (`ALLOWED`).
  - **2ª conta distinta**: permitido (`ALLOWED`).
  - **3ª conta distinta em diante**: bloqueado (`BLOCKED`, HTTP 403), impedindo o cadastro, exibindo alerta para o usuário procurar o suporte e gravando log em `SystemErrorLog`.
- A exclusão de um `WordPressSite` nunca deve apagar registros de `SiteRegistrationHistory`.

## Logs de Erro Obrigatórios (`SystemErrorLog`)
- Qualquer erro, falha de validação de cupom, tentativa bloqueada de cadastro de site na 3ª conta ou erro na API do Asaas deve obrigatoriamente gerar log em `SystemErrorLog` via `logSystemError` / `handleApiError`.

# Phase 40. Regras Permanentes de Segurança Pré-Produção (20 Pontos)

## Autenticação, Proxy e Isolamento Multi-Tenant
- Nenhum usuário com `passwordHash` nulo ou vazio pode autenticar via provedor `Credentials` (`src/auth.ts`).
- Credenciais administrativas baseadas em variáveis de ambiente devem ser comparadas exclusivamente com `crypto.timingSafeEqual` (constant-time).
- O proxy (`src/proxy.ts`) e o layout autenticado (`src/app/(app)/layout.tsx`) devem rejeitar requisições anônimas (retornando `HTTP 401` em `/api/*` privadas e redirecionando para `/login` em páginas privadas).
- `getSessionWorkspaceId()` (`src/lib/workspace.ts`) jamais pode fazer fallback silencioso para `DEFAULT_WORKSPACE_ID` em requisições HTTP sem sessão autenticada em produção; deve lançar `UnauthorizedWorkspaceError` (`401`).

## Rate Limiting, Brute Force e Webhooks Fail-Closed
- Validações de códigos OTP de 6 dígitos (`/api/auth/verify-code`, `/api/auth/forgot-password/reset`, `/api/auth/register`) devem invalidar/apagar o `VerificationToken` no banco e bloquear com `HTTP 429` após no máximo 5 tentativas incorretas, registrando em `SystemErrorLog`.
- Webhooks externos (`/api/webhooks/asaas`) operam obrigatoriamente em modo **Fail-Closed**: se `ASAAS_WEBHOOK_TOKEN` não estiver configurado ou se o header `asaas-access-token` divergir, a requisição é recusada com `HTTP 401` e registrada em `SystemErrorLog`.

## Sanitização contra XSS, Prevenção a SSRF e Mascaramento de Erros
- Todo conteúdo HTML dinâmico renderizado via `dangerouslySetInnerHTML` deve passar por `sanitizeHtml` (`src/lib/security/sanitize-html.ts`).
- Toda coleta remota de URLs (importação de afiliados, feeds RSS em `src/lib/rss.ts` e scraper em `src/lib/scraper.ts`) deve validar DNS/IP com `validateSafeRemoteUrl` (`src/lib/affiliate/ssrf.ts`), bloqueando loopback (`127.0.0.1`, `::1`), link-local (`169.254.169.254`) e redes privadas RFC 1918.
- Erros internos do Prisma/PostgreSQL nunca podem ser retornados em texto cru no JSON de resposta ao cliente (`getSafeClientErrorMessage` / `handleApiError`).

# Phase 42. Regras de Transcrição Multimídia (YouTube, Instagram, Áudio MP3) e UX Mobile-First

## Extração de Mídia e Segurança Anti-SSRF / Zero Shell Execution
- Nunca utilizar `child_process.exec`, `execSync` ou `spawn` (como `yt-dlp` ou `ffmpeg`) com URLs ou arquivos enviados pelo usuário. Toda extração e transcrição deve operar 100% via HTTP/HTTPS seguro e buffers em memória compatíveis com Serverless/Vercel.
- URLs enviadas para `/api/articles/transcribe` devem passar por allow-list estrita de domínios (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `instagram.com`, `www.instagram.com`) e validação Anti-SSRF (`validateSafeRemoteUrl`).
- Uploads de áudio (`.mp3`, `.m4a`, `.ogg`, `.wav`, `.webm`) devem validar **Magic Bytes** binários no servidor, respeitar o limite máximo de **25 MB** e ser processados exclusivamente em memória sem salvar arquivos executáveis no web root.
- Toda transcrição deve reutilizar as credenciais de IA do Workspace (OpenAI Whisper, Groq/OpenAI-Compatible ou Google Gemini Multimodal) de forma isolada por tenant (`workspaceId`).




