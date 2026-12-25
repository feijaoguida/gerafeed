-- Migration: 20261217120000_phase44_autopost_schedule_and_update
-- Idempotent & additive migration for Phase 44:
--   - ArticleStatus: add SCHEDULED
--   - Enums: ArticlePublishOrigin, AutoPostTriggerType, AutoPostRunStatus
--   - Article: wordpressPostUrl, scheduledAt, scheduledTimezone, scheduleAttempts, scheduleLastError, publishingLockAt, publishOrigin + indexes
--   - New tables: AutoPostConfig, AutoPostRun

-- ---------------------------------------------------------------------------
-- 1. Enums (idempotent)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'ArticleStatus' AND e.enumlabel = 'SCHEDULED'
  ) THEN
    ALTER TYPE "ArticleStatus" ADD VALUE 'SCHEDULED';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ArticlePublishOrigin') THEN
    CREATE TYPE "ArticlePublishOrigin" AS ENUM ('MANUAL', 'SCHEDULED', 'AUTO_POST');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AutoPostTriggerType') THEN
    CREATE TYPE "AutoPostTriggerType" AS ENUM ('CRON', 'MANUAL');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AutoPostRunStatus') THEN
    CREATE TYPE "AutoPostRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'SKIPPED');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Alter Article table (idempotent)
-- ---------------------------------------------------------------------------

ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "wordpressPostUrl" TEXT;
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "scheduledAt" TIMESTAMP(3);
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "scheduledTimezone" TEXT DEFAULT 'America/Sao_Paulo';
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "scheduleAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "scheduleLastError" TEXT;
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "publishingLockAt" TIMESTAMP(3);
ALTER TABLE "Article" ADD COLUMN IF NOT EXISTS "publishOrigin" "ArticlePublishOrigin" NOT NULL DEFAULT 'MANUAL';

CREATE INDEX IF NOT EXISTS "Article_status_scheduledAt_idx" ON "Article"("status", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Article_workspaceId_status_scheduledAt_idx" ON "Article"("workspaceId", "status", "scheduledAt");
CREATE INDEX IF NOT EXISTS "Article_workspaceId_publishOrigin_idx" ON "Article"("workspaceId", "publishOrigin");

-- ---------------------------------------------------------------------------
-- 3. Create AutoPostConfig table (idempotent)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "AutoPostConfig" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "schedules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "postsPerRun" INTEGER NOT NULL DEFAULT 1,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "wordpressSiteId" TEXT,
    "defaultCategoryId" TEXT,
    "sourceIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "publishStatus" TEXT NOT NULL DEFAULT 'publish',
    "ignoreLowRelevance" BOOLEAN NOT NULL DEFAULT true,
    "minAiScore" DOUBLE PRECISION NOT NULL DEFAULT 6,
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutoPostConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AutoPostConfig_workspaceId_key" ON "AutoPostConfig"("workspaceId");
CREATE INDEX IF NOT EXISTS "AutoPostConfig_enabled_idx" ON "AutoPostConfig"("enabled");
CREATE INDEX IF NOT EXISTS "AutoPostConfig_wordpressSiteId_idx" ON "AutoPostConfig"("wordpressSiteId");
CREATE INDEX IF NOT EXISTS "AutoPostConfig_defaultCategoryId_idx" ON "AutoPostConfig"("defaultCategoryId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AutoPostConfig_workspaceId_fkey') THEN
    ALTER TABLE "AutoPostConfig" ADD CONSTRAINT "AutoPostConfig_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AutoPostConfig_wordpressSiteId_fkey') THEN
    ALTER TABLE "AutoPostConfig" ADD CONSTRAINT "AutoPostConfig_wordpressSiteId_fkey"
      FOREIGN KEY ("wordpressSiteId") REFERENCES "WordPressSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AutoPostConfig_defaultCategoryId_fkey') THEN
    ALTER TABLE "AutoPostConfig" ADD CONSTRAINT "AutoPostConfig_defaultCategoryId_fkey"
      FOREIGN KEY ("defaultCategoryId") REFERENCES "WordPressCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Create AutoPostRun table (idempotent)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "AutoPostRun" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "runDate" TEXT NOT NULL,
    "slotTime" TEXT NOT NULL,
    "triggerType" "AutoPostTriggerType" NOT NULL DEFAULT 'CRON',
    "status" "AutoPostRunStatus" NOT NULL DEFAULT 'RUNNING',
    "collectedCount" INTEGER NOT NULL DEFAULT 0,
    "generatedCount" INTEGER NOT NULL DEFAULT 0,
    "publishedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "publishedArticleIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "errorSummary" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutoPostRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AutoPostRun_configId_runDate_slotTime_key" ON "AutoPostRun"("configId", "runDate", "slotTime");
CREATE INDEX IF NOT EXISTS "AutoPostRun_workspaceId_createdAt_idx" ON "AutoPostRun"("workspaceId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "AutoPostRun_configId_createdAt_idx" ON "AutoPostRun"("configId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "AutoPostRun_status_idx" ON "AutoPostRun"("status");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AutoPostRun_configId_fkey') THEN
    ALTER TABLE "AutoPostRun" ADD CONSTRAINT "AutoPostRun_configId_fkey"
      FOREIGN KEY ("configId") REFERENCES "AutoPostConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AutoPostRun_workspaceId_fkey') THEN
    ALTER TABLE "AutoPostRun" ADD CONSTRAINT "AutoPostRun_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

