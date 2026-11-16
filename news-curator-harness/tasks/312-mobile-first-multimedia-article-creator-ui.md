# Task 312 — Interface Mobile-First Responsiva para Criação de Matérias via YouTube, Instagram, Áudio MP3 e Texto

## Objetivo
Evoluir a tela `/publishing/manual` (`src/app/(app)/publishing/manual/page.tsx`, `src/components/publishing/manual-article-creator.tsx` e atalhos em `src/app/(app)/publishing/page.tsx`) para oferecer as 3 modalidades de entrada (**Texto / Pauta**, **Link YouTube / Instagram** e **Áudio MP3 / Voz**) com fluxo duplo (*"Extrair Transcrição"* e *"Transcrever e Criar Matéria em 1 Clique"*), gravação de microfone no navegador e layout **100% responsivo para acesso via celular**.

## Escopo Técnico

### 1. Responsividade Mobile-First e Correção de Topo (`src/app/(app)/publishing/manual/page.tsx` e `ManualArticleCreator`)
- Ajustar o container da página para `px-4 pt-16 pb-28 sm:p-6 lg:pt-8 lg:pb-12 max-w-7xl mx-auto`, eliminando a sobreposição do botão fixo do menu hambúrguer mobile (`fixed top-4 left-4` da `Sidebar`) sobre o cabeçalho da página em smartphones.
- Converter a grade dos **4 Níveis de Complemento** (`Formatar`, `Leve`, `Média`, `Grande`) para `grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4`, tornando os cards compactos e escaneáveis no celular sem exigir rolagem excessiva.
- Implementar **Barra de Ação Fixa no Rodapé Mobile (`sticky bottom-3 z-20`)** com `backdrop-blur-md` para que o botão principal de gerar matéria esteja sempre ao alcance do polegar.

### 2. Abas de Fonte de Entrada (Touch-Friendly Segmented Control)
- Criar seletor de abas com altura mínima de toque de `48px` (`min-h-12`) no Card de Conteúdo:
  1. **📝 Texto / Pauta** (entrada manual direta);
  2. **🎬 YouTube / Instagram** (link de Vídeo, Shorts ou Reels);
  3. **🎵 Áudio MP3 / Voz** (upload de `.mp3`, `.m4a`, `.ogg`, `.wav` ou gravação pelo microfone).

### 3. Aba "YouTube / Instagram"
- Campo de URL amplo com detecção visual instantânea de plataforma (badge **YouTube** vermelho ou **Instagram** rosa/roxo).
- Botão **"Colar Link"** (`navigator.clipboard.readText()`) ao lado do input para facilitar o uso no celular com 1 toque.
- Dois botões de ação claros:
  - **"Extrair e Ler Transcrição"**: chama `POST /api/articles/transcribe`, preenche automaticamente o campo `rawText` (e `title` se estiver vazio) e exibe um card de resumo da mídia extraída (com botão **"Usar capa do vídeo na matéria"** caso `thumbnailUrl` esteja disponível).
  - **"Transcrever e Criar Matéria (1-Clique)"**: executa a transcrição e, assim que concluída, dispara imediatamente a criação da matéria (`POST /api/articles/manual`) no nível selecionado (`Formatar`, `Leve`, `Média` ou `Grande`), redirecionando para `/articles/[id]`.

### 4. Aba "Áudio MP3 / Voz"
- **Zona de Upload Tátil Mobile-First**:
  - Permite selecionar arquivo `.mp3`, `.m4a`, `.ogg` (WhatsApp), `.wav` ou `.webm` (máx. 25MB) direto do armazenamento do celular ou computador.
  - Exibe nome do arquivo, tamanho em MB, player `<audio controls>` nativo para conferência e botão para remover/trocar.
- **Gravador de Voz Direto no Navegador (`MediaRecorder API`)**:
  - Botão **"Gravar Voz pelo Microfone"** com indicador pulsante de gravação, contador de tempo (`MM:SS`) e botão **"Parar Gravação"**, gerando automaticamente o arquivo de áudio pronto para transcrever.
- Dois botões de ação claros (idênticos ao fluxo de link):
  - **"Transcrever Áudio para o Texto"** (para revisar a transcrição antes);
  - **"Transcrever Áudio e Criar Matéria (1-Clique)"** (fluxo direto ponta a ponta).

### 5. Atualização da Central de Publicação (`/publishing`)
- Atualizar as descrições em `src/app/(app)/publishing/page.tsx` para destacar que o fluxo de criação manual agora aceita **Links do YouTube, Instagram Reels e Arquivos de Áudio MP3**.

## Critérios de Aceite (Definition of Done)
- [x] Abas *Texto / Pauta*, *YouTube / Instagram* e *Áudio MP3 / Voz* funcionando em `ManualArticleCreator`.
- [x] Fluxo de 2 etapas (*Extrair Transcrição para revisar*) e fluxo de 1 clique (*Transcrever e Criar Matéria*) operacionais tanto para links quanto para MP3/áudio gravado.
- [x] Opção de usar a thumbnail extraída do vídeo como Foto de Capa com 1 clique.
- [x] Layout testado e 100% responsivo para telas mobile (`360px`–`430px`) e desktop, sem sobreposição com o menu hambúrguer e sem uso de `alert()`/`confirm()` nativos.
- [x] `npx tsc --noEmit` e `npm run lint` passando sem erros.

