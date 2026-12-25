-- Migration: 20261217123000_article_unique_original_url_per_workspace
-- Escopa a unicidade de Article.originalUrl por workspace (multi-tenant)

DROP INDEX IF EXISTS "Article_originalUrl_key";

CREATE UNIQUE INDEX IF NOT EXISTS "Article_workspaceId_originalUrl_key"
  ON "Article"("workspaceId", "originalUrl");

