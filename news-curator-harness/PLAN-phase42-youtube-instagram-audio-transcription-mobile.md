# PLAN — Phase 42: Transcrição de Links do YouTube e Instagram, Envio/Gravação de Áudio MP3 e UX Mobile-First na Criação de Matérias

## 1. Contexto e Objetivo
Evoluir a central de **Criar Matéria por Texto / Pauta** (`/publishing/manual` e `src/components/publishing/manual-article-creator.tsx`) para operar como uma **Central Multimídia Mobile-First**, permitindo que jornalistas, editores e criadores produzam matérias completas a partir de:
1. **Links do YouTube** (`youtube.com/watch?v=...`, `youtu.be/...`, `youtube.com/shorts/...`, `youtube.com/live/...`);
2. **Links do Instagram** (`instagram.com/reel/...`, `instagram.com/p/...`, `instagram.com/tv/...`);
3. **Arquivos de Áudio MP3 e Formatos Mobile** (`.mp3`, `.m4a`, `.ogg` de WhatsApp, `.wav`, `.webm`) + **Gravação de Voz Direta pelo Microfone no Navegador** (`MediaRecorder API`);
4. **Texto / Pauta / Entrevista escrita** (preservando os 4 níveis de complemento da Phase 35: `FORMAT_ONLY`, `LIGHT`, `MEDIUM`, `LARGE`).

Toda a experiência de tela deve ser **100% responsiva e otimizada para acesso via celular** (corrigindo sobreposição do botão hambúrguer mobile, criando abas táteis de $\ge 48\text{px}$, botão de colar da área de transferência, player de áudio integrado, grid compacto `2x2` para os 4 níveis no celular e barra de ação *sticky* inferior).

---

## 2. Decisões Arquiteturais (Alinhadas com o Usuário)

| Frente | Decisão Aprovada | Detalhamento Técnico |
|---|---|---|
| **1. Pipeline de Extração YouTube & Instagram** | **Pipeline Híbrido em Cascata (Zero Configuração Extra Obrigatória)** | **YouTube**: 1º Metadados via `oEmbed` + Legendas Nativas (`innertube`/`timedtext`); 2º Google Gemini Multimodal direto via `fileData.fileUri` (sem bloqueio de IP em serverless e capaz de ouvir vídeos sem legenda); 3º Fallback opcional via `SUPADATA_API_KEY` ou descrição completa.<br>**Instagram**: 1º Extração via endpoint público `/p/{shortcode}/embed/captioned/` e OpenGraph (capturando a **legenda escrita/caption** + **stream de vídeo `.mp4`** para transcrição de áudio via IA); 2º Fallback opcional via `SUPADATA_API_KEY`. |
| **2. Motor Speech-to-Text (Áudio MP3 e Reels)** | **Multi-Provider usando as chaves já cadastradas no Workspace** | `AudioTranscriptionService` (`src/lib/ai/transcription.ts`) roteia automaticamente: 1º **OpenAI Whisper** (`whisper-1` / `gpt-4o-mini-transcribe`) ou **Groq / OpenAI-Compatible** (`whisper-large-v3-turbo`); 2º **Google Gemini Multimodal** (`inlineData` base64 `audio/*`); aceitando também `GROQ_API_KEY` ou `OPENAI_API_KEY` de ambiente como contingência. |
| **3. Formatos de Áudio & Captura Mobile** | **MP3 + Formatos de Celular + Microfone no Navegador** | Suporte nativo a `.mp3`, `.m4a` (Gravador iPhone/Android), `.ogg` (Áudio de WhatsApp), `.wav` e `.webm`, além de gravador de voz direto na tela via `MediaRecorder` com cronômetro e preview `<audio controls>`. |
| **4. Fluxo de Ação na Tela** | **Duplo: "Extrair Transcrição (Revisar)" + "Transcrever e Criar Matéria (1-Clique)"** | O usuário pode apenas extrair a transcrição para o campo `rawText` (para revisar/editar nomes próprios antes de gerar) **ou** clicar em *"Transcrever e Criar Matéria Agora"* para executar transcrição + geração editorial em sequência automática, além de poder usar a *thumbnail* do vídeo como Foto de Capa com 1 toque. |

---

## 3. Sequência de Tasks da Phase 42

| Task | Arquivo | Entrega | Depende de |
|---|---|---|---|
| **309** | [tasks/309-media-url-parser-and-youtube-instagram-extractors.md](tasks/309-media-url-parser-and-youtube-instagram-extractors.md) | Parser e validador Anti-SSRF de URLs de mídia (`src/lib/media/url-parser.ts`) + Extratores em cascata do YouTube (`src/lib/media/youtube-extractor.ts`) e Instagram (`src/lib/media/instagram-extractor.ts`) | Autorização |
| **310** | [tasks/310-multi-provider-audio-transcription-service.md](tasks/310-multi-provider-audio-transcription-service.md) | Validador binário de Magic Bytes de áudio (`.mp3`, `.m4a`, `.ogg`, `.wav`, `.webm` $\le 25\text{MB}$) e `AudioTranscriptionService` multi-provider (`src/lib/ai/transcription.ts`) | 309 |
| **311** | [tasks/311-transcribe-api-endpoint-and-security-guards.md](tasks/311-transcribe-api-endpoint-and-security-guards.md) | Endpoint unificado `POST /api/articles/transcribe` (JSON `{ url }` para YouTube/Instagram e `multipart/form-data` para MP3/áudio) com autenticação multi-tenant, rate limiting e logs em `SystemErrorLog` | 309, 310 |
| **312** | [tasks/312-mobile-first-multimedia-article-creator-ui.md](tasks/312-mobile-first-multimedia-article-creator-ui.md) | Refatoração Mobile-First de `/publishing/manual` e `ManualArticleCreator` com Abas (*Texto*, *YouTube/Instagram*, *Áudio MP3/Voz*), gravador de microfone, botão *Colar*, uso de capa do vídeo, fluxo de 1-clique e barra *sticky* mobile | 311 |
| **313** | [tasks/313-phase42-e2e-tests-security-audit-and-hardening.md](tasks/313-phase42-e2e-tests-security-audit-and-hardening.md) | Suíte E2E `scripts/phase42/test-transcription-and-mobile-e2e.ts`, Security Scanner, Auditoria de Segurança, `npx tsc --noEmit`, `npm run lint`, `npm run build` e atualização de `PROGRESS.md` e `MEMORY.md` | 312 |

---

## 4. Plano de Verificação e Segurança (`mandatory-secure-web-skills`)

1. **Segurança no Upload de Arquivos de Áudio**:
   - Validação de extensão (`.mp3`, `.m4a`, `.mp4`, `.ogg`, `.oga`, `.wav`, `.webm`), `Content-Type` e **Magic Bytes** binários do cabeçalho (`ID3` / frame sync `0xFF` para MP3, `ftyp` para M4A/MP4, `OggS` para OGG, `RIFF`+`WAVE` para WAV, `0x1A 0x45 0xDF 0xA3` para WebM).
   - Limite estrito de **25 MB** (`MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024`).
   - Processamento 100% em memória (`Buffer`), sem gravar arquivos no web root público e sem interpolar nomes de arquivos do cliente em caminhos de disco.
2. **Proteção Anti-SSRF e Zero Command Injection**:
   - Proibição absoluta de `child_process.exec` / `spawn`.
   - Allow-list estrita de domínios (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `instagram.com`, `www.instagram.com`) combinada com `validateSafeRemoteUrl` (`src/lib/affiliate/ssrf.ts`) para bloquear IPs privados RFC 1918, loopback e link-local em todas as requisições e downloads de stream CDN.
3. **Prevenção contra XSS**:
   - Toda transcrição, título ou legenda extraída de terceiros é tratada como texto plano não-confiável, escapada via React JSX e sanitizada via `escapeHtmlText` / `sanitizeHtml`.
4. **Autenticação, Rate Limiting e Observabilidade**:
   - Sessão validada via `getSessionWorkspaceId()`, rate limit por workspace/IP e registro de erros em `SystemErrorLog` (`module: "AI"`).

