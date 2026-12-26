-- Migration: 20261226204000_phase44_multi_autopost_configs
-- Allows multiple AutoPostConfig routines per Workspace (e.g. Site A + Humor + RSS 1, Site B + Notícias + RSS 2)
-- Idempotent & additive SQL

ALTER TABLE "AutoPostConfig" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL DEFAULT 'Autopostagem Padrão';

DROP INDEX IF EXISTS "AutoPostConfig_workspaceId_key";

CREATE INDEX IF NOT EXISTS "AutoPostConfig_workspaceId_idx" ON "AutoPostConfig"("workspaceId");
CREATE INDEX IF NOT EXISTS "AutoPostConfig_workspaceId_enabled_idx" ON "AutoPostConfig"("workspaceId", "enabled");

