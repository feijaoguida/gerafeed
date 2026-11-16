# Task 310 — Validador de Magic Bytes e Serviço Multi-Provider de Transcrição de Áudio (`AudioTranscriptionService`)

## Objetivo
Implementar o serviço central `AudioTranscriptionService` (`src/lib/ai/transcription.ts`) capaz de validar arquivos de áudio por assinatura binária (*Magic Bytes*), impor limite de 25MB e transcrever áudios (`.mp3`, `.m4a`, `.ogg`, `.wav`, `.webm`) e vídeos do YouTube/Instagram reutilizando automaticamente os provedores de IA já configurados no Workspace (**OpenAI Whisper**, **Groq / OpenAI-Compatible** e **Google Gemini Multimodal**).

## Escopo Técnico

### 1. Validação Binária de Segurança para Arquivos de Áudio (`validateAudioBuffer`)
- Definir `MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024` (25 MB) e `MIN_AUDIO_UPLOAD_BYTES = 128`.
- Allow-list de extensões permitidas: `.mp3`, `.m4a`, `.mp4`, `.ogg`, `.oga`, `.opus`, `.wav`, `.webm`.
- Allow-list de MIME types permitidos: `audio/mpeg`, `audio/mp3`, `audio/mp4`, `audio/x-m4a`, `audio/m4a`, `audio/aac`, `audio/ogg`, `audio/opus`, `audio/wav`, `audio/x-wav`, `audio/wave`, `audio/webm`, `video/mp4`, `video/webm`.
- **Inspeção de Magic Bytes (Cabeçalho Binário)**:
  - **MP3**: Bytes iniciais `0x49 0x44 0x33` (`"ID3"`) **ou** MPEG audio frame sync (`byte[0] === 0xFF && (byte[1] & 0xE0) === 0xE0`).
  - **M4A / MP4**: Bytes `4..8` iguais a `"ftyp"` (`0x66 0x74 0x79 0x70`).
  - **OGG / Opus (WhatsApp Audio)**: Bytes `0..4` iguais a `"OggS"` (`0x4F 0x67 0x67 0x53`).
  - **WAV**: Bytes `0..4` iguais a `"RIFF"` (`0x52 0x49 0x46 0x46`) e bytes `8..12` iguais a `"WAVE"` (`0x57 0x41 0x56 0x45`).
  - **WebM (MediaRecorder navegador)**: Bytes `0..4` iguais a `0x1A 0x45 0xDF 0xA3`.
- Rejeitar imediatamente com erro claro (`400`) qualquer buffer vazio, acima de 25MB, ou cujo cabeçalho binário não corresponda a um formato de áudio/mídia legítimo (ex.: executável `.exe`, script `.sh`, HTML/JSON renomeado para `.mp3`).

### 2. Transcrição Multi-Provider de Buffer de Áudio (`transcribeAudioBuffer`)
- Resolver as credenciais de IA do Workspace (`getConfig<AIProviderConfigStored>("aiProvider", workspaceId)`) e variáveis de ambiente (`GROQ_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`), descriptografando a `apiKey` server-side via `decrypt()`.
- Suportar roteamento inteligente em cascata:
  1. **OpenAI ou OpenAI-Compatible (incluindo Groq)**:
     - Se o provedor ativo for `openai`, `openai-compatible` (ex.: `api.groq.com`) ou se houver `GROQ_API_KEY` / `OPENAI_API_KEY`:
     - Utilizar o SDK `OpenAI` (`toFile(buffer, safeFilename, { type: detectedMimeType })`) chamando `client.audio.transcriptions.create` com `model: isGroq ? "whisper-large-v3-turbo" : "whisper-1"`, `language: "pt"`, e timeout de `60000ms` (`60s`).
  2. **Google Gemini Multimodal (`inlineData`)**:
     - Se o provedor ativo do Workspace for `gemini` (ou como fallback quando OpenAI/Groq não estiverem configurados e houver chave Gemini):
     - Enviar o buffer em base64 no campo `inlineData: { mimeType: detectedMimeType, data: buffer.toString("base64") }` para `${baseUrl}/models/${geminiModel}:generateContent` com `AbortSignal.timeout(60000)` e prompt determinístico solicitando a transcrição integral e fiel do áudio em português sem inventar informações.

### 3. Transcrição Direta de Vídeo Público do YouTube via Google Gemini (`transcribeYouTubeUrlWithGemini`)
- Quando um vídeo do YouTube não possuir legendas nativas desbloqueadas e o Workspace (ou ambiente) possuir chave do Google Gemini configurada:
  - Enviar `{ fileData: { mimeType: "video/*", fileUri: canonicalYouTubeUrl } }` para a API do Gemini (`gemini-1.5-flash` / `gemini-2.0-flash` / modelo configurado) solicitando a transcrição detalhada da fala do vídeo em português.

## Critérios de Aceite (Definition of Done)
- [x] `src/lib/ai/transcription.ts` criado com `validateAudioBuffer`, `transcribeAudioBuffer` e `transcribeYouTubeUrlWithGemini`.
- [x] Magic Bytes validados para MP3 (`ID3` e sync frame), M4A/MP4 (`ftyp`), OGG (`OggS`), WAV (`RIFF`/`WAVE`) e WebM (`0x1A45DFA3`).
- [x] Suporte completo a OpenAI Whisper, Groq Whisper e Google Gemini Multimodal com timeouts estritos (`60s`).
- [x] `npx tsc --noEmit` e `npm run lint` passando sem erros.

