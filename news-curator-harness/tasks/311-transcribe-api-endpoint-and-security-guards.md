# Task 311 — Endpoint Unificado `POST /api/articles/transcribe` e Guardas de Segurança

## Objetivo
Criar o endpoint autenticado `POST /api/articles/transcribe` (`src/app/api/articles/transcribe/route.ts`) para processar tanto **Links do YouTube e Instagram** (via payload JSON `{ url }`) quanto **Uploads/Gravações de Áudio MP3 e formatos mobile** (via `multipart/form-data`), orquestrando os extratores da Task 309 e o `AudioTranscriptionService` da Task 310 com isolamento multi-tenant, rate limiting e logging em `SystemErrorLog`.

## Escopo Técnico

### 1. Autenticação, Rate Limiting e Multi-Tenant
- Validar `workspaceId = await getSessionWorkspaceId()` (retornando HTTP 401 se não autenticado).
- Aplicar proteção de Rate Limiting (`checkRateLimit` de `src/lib/security/rate-limit.ts`) por `workspaceId` (ex.: máximo de 20 transcrições a cada 5 minutos por workspace) para proteger cotas de IA e prevenir abuso.

### 2. Modo 1 — Upload de Arquivo de Áudio (`multipart/form-data`)
- Ler `file` do `formData()`.
- Validar presença, tamanho ($\le 25\text{MB}$), extensão sanitizada via `path.basename()` e assinatura binária via `validateAudioBuffer(buffer, filename, file.type)`.
- Chamar `AudioTranscriptionService.transcribeAudioBuffer({ buffer, filename, mimeType, workspaceId })`.
- Retornar JSON padronizado:
  ```json
  {
    "success": true,
    "sourceType": "AUDIO_FILE",
    "title": "Sugestão de título baseada no nome do arquivo ou primeira frase",
    "transcript": "Texto completo transcrito...",
    "thumbnailUrl": null,
    "author": null,
    "providerUsed": "OpenAI Whisper | Gemini Audio | Groq Whisper"
  }
  ```

### 3. Modo 2 — Link do YouTube ou Instagram (`application/json` com `{ url }`)
- Validar e classificar a URL usando `parseAndValidateMediaUrl(url)` (`src/lib/media/url-parser.ts`).
- **Se `platform === "YOUTUBE"`**:
  1. Executar `extractYouTubeContent(parsedUrl)` (Task 309).
  2. Se a legenda nativa/Supadata foi extraída com sucesso, utilizá-la imediatamente como `transcript`.
  3. Se o vídeo não possuir legenda nativa disponível, acionar automaticamente o fallback `transcribeYouTubeUrlWithGemini(parsedUrl.canonicalUrl, workspaceId)` (Task 310) e/ou compor com a descrição completa do vídeo.
  4. Retornar `{ success: true, sourceType: "YOUTUBE", title, transcript, thumbnailUrl, author, canonicalUrl, providerUsed }`.
- **Se `platform === "INSTAGRAM"`**:
  1. Executar `extractInstagramContent(parsedUrl)` (Task 309).
  2. Se `videoBuffer` (stream `.mp4` do Reel) foi obtido, transcrever a fala via `AudioTranscriptionService.transcribeAudioBuffer` e combinar de forma estruturada com a `caption` (legenda escrita do post) para que nenhum dado (nomes, @perfis, datas na legenda + fala do vídeo) seja perdido.
  3. Caso apenas a `caption` ou transcrição via fallback esteja disponível, retorná-la com clareza.
  4. Retornar `{ success: true, sourceType: "INSTAGRAM", title, transcript, thumbnailUrl, author, canonicalUrl, providerUsed }`.

### 4. Tratamento de Erros e Auditoria (`SystemErrorLog`)
- Adicionar cabeçalho `X-Content-Type-Options: nosniff`.
- Capturar erros de validação (`400`) com mensagens claras para o usuário (ex.: URL não pertence ao YouTube/Instagram, Reel privado, arquivo não é um áudio válido, chave de IA não configurada).
- Registrar falhas inesperadas ou bloqueios em `SystemErrorLog` via `handleApiError` (`module: "AI"`, `screen: "Transcrição Multimídia (YouTube/Instagram/MP3)"`).

## Critérios de Aceite (Definition of Done)
- [x] `src/app/api/articles/transcribe/route.ts` criado suportando `multipart/form-data` (áudio) e `application/json` (URL YouTube/Instagram).
- [x] Isolamento multi-tenant (`getSessionWorkspaceId`), rate limiting e validação de Magic Bytes/SSRF ativos.
- [x] Erros registrados em `SystemErrorLog` sem vazar detalhes internos de infraestrutura.
- [x] `npx tsc --noEmit` e `npm run lint` passando sem erros.

