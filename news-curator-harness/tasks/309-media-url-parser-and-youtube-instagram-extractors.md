# Task 309 — Parser Anti-SSRF de URLs de Mídia e Extratores em Cascata do YouTube e Instagram

## Objetivo
Implementar o módulo de validação e parsing seguro de URLs de vídeo/post (`src/lib/media/url-parser.ts`) e os extratores em cascata para **YouTube** (`src/lib/media/youtube-extractor.ts`) e **Instagram** (`src/lib/media/instagram-extractor.ts`), garantindo proteção Anti-SSRF, timeouts estritos e ausência total de execução de binários de sistema (`exec`/`spawn`).

## Escopo Técnico

### 1. Parser e Validador Anti-SSRF (`src/lib/media/url-parser.ts`)
- Criar o tipo `MediaPlatform = "YOUTUBE" | "INSTAGRAM"` e a interface `ParsedMediaUrl`:
  - `platform: MediaPlatform`
  - `id: string` (`videoId` de 11 caracteres para YouTube ou `shortcode` alfanumérico para Instagram)
  - `canonicalUrl: string`
  - `originalUrl: string`
- Suportar formatos de URL do **YouTube**:
  - `https://www.youtube.com/watch?v={videoId}`
  - `https://youtu.be/{videoId}`
  - `https://www.youtube.com/shorts/{videoId}`
  - `https://www.youtube.com/live/{videoId}`
  - `https://m.youtube.com/watch?v={videoId}`
- Suportar formatos de URL do **Instagram**:
  - `https://www.instagram.com/reel/{shortcode}/`
  - `https://www.instagram.com/reels/{shortcode}/`
  - `https://www.instagram.com/p/{shortcode}/`
  - `https://www.instagram.com/tv/{shortcode}/`
- Aplicar **Allow-list estrita de domínios** (`youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`, `instagram.com`, `www.instagram.com`) combinada com `validateSafeRemoteUrl` (`src/lib/affiliate/ssrf.ts`) para bloquear protocolos diferentes de `http:`/`https:`, credenciais na URL, `localhost`, loopback (`127.0.0.1`, `::1`), link-local e faixas privadas RFC 1918.

### 2. Extrator em Cascata do YouTube (`src/lib/media/youtube-extractor.ts`)
- **Camada 1 — Metadados Oficiais (`oEmbed`) + Legendas Nativas (`Innertube` / `timedtext`)**:
  - Consultar `https://www.youtube.com/oembed?url={canonicalUrl}&format=json` com `AbortSignal.timeout(10000)` para obter `title`, `author_name` e `thumbnail_url` (com upgrade para alta resolução `hqdefault.jpg` / `maxresdefault.jpg`).
  - Extrair *Closed Captions* (legendas manuais ou geradas automaticamente pelo YouTube, priorizando `pt`, `pt-BR`, `en`, ou a primeira faixa disponível) via API Player `innertube` (`https://www.youtube.com/youtubei/v1/player`) e/ou parsing das `captionTracks` da página do vídeo, limpando tags XML/HTML e entidades (`&amp;`, `&#39;`, etc.).
- **Camada 2 — Fallback API Unificada (`SUPADATA_API_KEY`, se configurada)**:
  - Caso `process.env.SUPADATA_API_KEY` esteja presente e a Camada 1 não retorne legenda, consultar `https://api.supadata.ai/v1/transcript?url={canonicalUrl}` com `AbortSignal.timeout(20000)`.
- **Camada 3 — Fallback de Descrição e Metadados da Página**:
  - Extrair `shortDescription` do `playerResponse` / meta tags `og:description` para enriquecer o contexto caso o vídeo seja mudo ou precise ser encaminhado ao motor multimodal do Gemini na Task 310/311.

### 3. Extrator em Cascata do Instagram (`src/lib/media/instagram-extractor.ts`)
- **Camada 1 — Rota Pública de Embed (`/p/{shortcode}/embed/captioned/`) e OpenGraph**:
  - Consultar `https://www.instagram.com/p/${shortcode}/embed/captioned/` com `AbortSignal.timeout(15000)` e headers seguros de navegador.
  - Extrair do HTML/JSON embutido:
    - `caption` (legenda completa escrita no post/Reel);
    - `videoUrl` (URL direta do arquivo `.mp4` no CDN `*.cdninstagram.com` / `*.fbcdn.net`, quando presente);
    - `thumbnailUrl` (`display_url` / `og:image`);
    - `author` (`username` / título).
  - Caso `videoUrl` seja encontrada, validar a URL do CDN com `validateSafeRemoteUrl` antes de baixar o buffer de mídia em memória (limitado a `25 MB` e timeout de `20s`) para posterior envio ao `AudioTranscriptionService`.
- **Camada 2 — Fallback API Unificada (`SUPADATA_API_KEY`, se configurada)**:
  - Se o embed do Instagram não retornar legenda nem vídeo e `process.env.SUPADATA_API_KEY` estiver configurado, consultar `https://api.supadata.ai/v1/transcript?url={canonicalUrl}`.

## Critérios de Aceite (Definition of Done)
- [x] `src/lib/media/url-parser.ts` criado e validando estritamente URLs do YouTube e Instagram com bloqueio Anti-SSRF.
- [x] `src/lib/media/youtube-extractor.ts` criado com cascata (oEmbed + legendas nativas + fallback Supadata/descrição) e `AbortSignal.timeout`.
- [x] `src/lib/media/instagram-extractor.ts` criado com extração de caption, thumbnail e stream `.mp4` seguro via `/embed/captioned/`.
- [x] Nenhum uso de `child_process.exec` ou `spawn`.
- [x] `npx tsc --noEmit` e `npm run lint` passando sem erros.

