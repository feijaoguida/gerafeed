# Task 319 — Atualização Completa de Matéria Já Publicada no WordPress

## Objetivo
Permitir que artigos com `status = PUBLISHED` e `wordpressPostId` sejam editados no GeraFeed e atualizados diretamente no post existente do WordPress (`POST /wp-json/wp/v2/posts/{postId}`), sincronizando todos os campos sem duplicar posts.

## Escopo Técnico
1. **Publicador (`src/lib/wordpress.ts` e `src/lib/publisher/publication-sync.ts`)**:
   - Evoluir `publishArticleToWordPress(articleId, workspaceId, options?)` para detectar quando o artigo já tem `wordpressPostId` (e não foi solicitado `forceNewPost: true`) e enviar para `POST /wp-json/wp/v2/posts/{wordpressPostId}`.
   - Sincronizar: título, conteúdo HTML completo (com blocos afiliados resolvidos e imagens inline enviadas à Media Library), resumo (`excerpt`), categoria, tags, imagem destacada (`featured_media`) e Yoast SEO meta (`_yoast_wpseo_*`).
   - Persistir `wordpressPostUrl` (`wpResponse.link`) via `PublicationSyncService.recordPublication`.
   - Tratar `HTTP 404` do WordPress retornando erro claro com código `WORDPRESS_POST_NOT_FOUND` para que o usuário possa optar explicitamente por republicar como novo post.
   - Unificar `PublicationSyncService.republishArticle` para usar o pipeline completo.
2. **Detecção de Alterações (`src/lib/affiliate/article-persistence-service.ts`)**:
   - Marcar `needsRepublish = true` quando qualquer campo editorial relevante (`title`, `summary`, `content`, `categoryId`, `tags`, `selectedImage`, `seoTitle`, `seoDescription`, `seoFocusKeyword`) for alterado em um artigo `PUBLISHED`.
3. **Endpoints**:
   - `/api/articles/[id]/approve` e `/api/articles/[id]/republish`: suportar `forceNewPost?: boolean` e retornar `updated: boolean`, `wordpressPostId` e `wordpressPostUrl`.
4. **UI (`/articles/[id]` e `AffiliateArticleEditor`)**:
   - Quando `status === "PUBLISHED"`: exibir banner com última sincronização, link "Abrir no WordPress", alerta quando `needsRepublish` estiver ativo, bloquear troca acidental de `wordpressSiteId`, e alterar botão principal para **"Salvar e Atualizar no WordPress"**.

## Critérios de Aceite (Definition of Done)
- [ ] Editar matéria publicada e clicar em "Salvar e Atualizar no WordPress" chama `/wp-json/wp/v2/posts/{id}` sem duplicar post.
- [ ] `wordpressPostUrl` salvo e exibido na UI.
- [ ] Tratamento explícito de 404 no WordPress implementado.
- [ ] `npx tsc --noEmit` PASS.

