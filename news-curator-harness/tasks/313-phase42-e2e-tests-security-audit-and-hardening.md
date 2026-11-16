# Task 313 — Testes E2E Automatizados da Phase 42, Auditoria de Segurança e Hardening

## Objetivo
Validar ponta a ponta todas as entregas da **Phase 42** através de uma suíte de testes automatizados (`scripts/phase42/test-transcription-and-mobile-e2e.ts`), executar o scanner de segurança (`run_security_scanner`), validar `npx tsc --noEmit`, `npm run lint` e `npm run build`, e atualizar `PROGRESS.md` e `MEMORY.md` com evidências verificáveis.

## Escopo Técnico

### 1. Suíte de Testes E2E (`scripts/phase42/test-transcription-and-mobile-e2e.ts`)
Criar script executável via `npx tsx scripts/phase42/test-transcription-and-mobile-e2e.ts` verificando:
1. **Cenário 1 — Parser e Proteção Anti-SSRF de URLs de Mídia (`url-parser.ts`)**:
   - Reconhecimento correto de URLs do YouTube (`watch?v=`, `youtu.be/`, `shorts/`, `live/`, `m.youtube.com`) e extração do `videoId` de 11 caracteres.
   - Reconhecimento correto de URLs do Instagram (`reel/`, `reels/`, `p/`, `tv/`) e extração do `shortcode`.
   - Bloqueio estrito de domínios não autorizados (`evil.com`, `127.0.0.1`, `localhost`, `169.254.169.254`, `192.168.1.1`, `file://`, `javascript:`).
2. **Cenário 2 — Validação Binária de Magic Bytes de Áudio (`transcription.ts`)**:
   - Aceitação de buffers legítimos com assinatura MP3 (`ID3` e sync frame `0xFF 0xFB`), M4A (`ftyp`), OGG (`OggS`), WAV (`RIFF`/`WAVE`) e WebM (`0x1A 0x45 0xDF 0xA3`).
   - Rejeição imediata de arquivos falsos/maliciosos (ex.: script HTML/JS ou executável renomeado para `malicious.mp3`, arquivo vazio ou acima de 25MB).
3. **Cenário 3 — Extratores de YouTube e Instagram e Pipeline de Transcrição**:
   - Verificação da estrutura de retorno e resiliência de `extractYouTubeContent` e `extractInstagramContent`.
   - Verificação do contrato da rota `POST /api/articles/transcribe` (autenticação, rate limiting, tratamento de multipart MP3 e JSON URL).
4. **Cenário 4 — Criação de Matéria a partir de Transcrição nos 4 Níveis (`FORMAT_ONLY`, `LIGHT`, `MEDIUM`, `LARGE`)**:
   - Validação da integração entre a transcrição obtida e a geração da matéria final com capa e parágrafos HTML sanitizados.
5. **Cenário 5 — Verificação de Responsividade Mobile-First e Segurança Frontend**:
   - Inspeção estática garantindo presença das abas multimídia, classes responsivas mobile (`pt-16`, `grid-cols-2`, barra sticky), ausência de `child_process.exec`/`spawn`, e ausência de `alert()`/`confirm()`/`dangerouslySetInnerHTML` inseguro.

### 2. Verificação de Segurança e Build de Produção
- Executar `run_security_scanner` nos arquivos criados e modificados na Phase 42.
- Executar `npx tsc --noEmit` (0 erros).
- Executar `npm run lint` (0 erros).
- Executar `npm run build` (build de produção Next.js limpo).
- Atualizar `news-curator-harness/PROGRESS.md` e `news-curator-harness/MEMORY.md`.

## Critérios de Aceite (Definition of Done)
- [x] `npx tsx scripts/phase42/test-transcription-and-mobile-e2e.ts`: PASS (5/5 cenários aprovados).
- [x] Revisão de segurança estática e E2E executada sem vulnerabilidades nos arquivos da Phase 42 (SSRF, Magic Bytes, headers CSP/`Permissions-Policy`/`nosniff`, `x-goog-api-key` via header, `sanitizeHtml`, zero `child_process`/`alert`/`dangerouslySetInnerHTML`; extensão SecureCoder não ativa neste terminal).
- [x] `npx tsc --noEmit`: PASS (0 erros).
- [x] `npm run lint`: PASS (0 erros).
- [x] `npm run build`: PASS (108/108 páginas geradas com Turbopack).
- [x] Evidências objetivas registradas em `PROGRESS.md` e resumo arquitetural consolidado em `MEMORY.md`.

