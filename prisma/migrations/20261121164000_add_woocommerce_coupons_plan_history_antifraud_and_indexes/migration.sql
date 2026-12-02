-- Migration: 20261121164000_add_woocommerce_coupons_plan_history_antifraud_and_indexes
-- Idempotent & additive consolidation migration covering:
--   - Phase 37/38: WordPressSite & Product WooCommerce fields
--   - Phase 39: Coupon, CouponPlan, CouponRedemption, PlanHistory, SiteRegistrationHistory + BillingCheckoutSession/Subscription coupon fields
--   - Phase 41: Multi-tenant composite indexes (Article, Invoice, Product, ProductOffer, Source, SystemErrorLog)
--   - Phase 43: CouponBillingCycle enum & Coupon.billingCycle column
--   - Alignment of SystemSetting.updatedAt default with Prisma @updatedAt

-- ---------------------------------------------------------------------------
-- 1. Create Enums (idempotent)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CouponDiscountType') THEN
    CREATE TYPE "CouponDiscountType" AS ENUM ('PERCENTAGE', 'FIXED_DISCOUNT', 'FIXED_PRICE');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CouponCustomerType') THEN
    CREATE TYPE "CouponCustomerType" AS ENUM ('NEW', 'BASE', 'BOTH');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CouponBillingCycle') THEN
    CREATE TYPE "CouponBillingCycle" AS ENUM ('MONTHLY', 'YEARLY', 'BOTH');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Create New Tables (idempotent, created before FKs referencing them)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "Coupon" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "discountType" "CouponDiscountType" NOT NULL DEFAULT 'PERCENTAGE',
    "discountValue" DECIMAL(10,2) NOT NULL,
    "durationMonths" INTEGER NOT NULL DEFAULT 1,
    "customerType" "CouponCustomerType" NOT NULL DEFAULT 'NEW',
    "billingCycle" "CouponBillingCycle" NOT NULL DEFAULT 'BOTH',
    "validFrom" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3),
    "maxUses" INTEGER,
    "maxUsesPerWorkspace" INTEGER NOT NULL DEFAULT 1,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Coupon" ADD COLUMN IF NOT EXISTS "billingCycle" "CouponBillingCycle" NOT NULL DEFAULT 'BOTH';

CREATE TABLE IF NOT EXISTS "CouponPlan" (
    "id" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CouponPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "CouponRedemption" (
    "id" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT,
    "planId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "originalAmount" DECIMAL(10,2) NOT NULL,
    "discountedAmount" DECIMAL(10,2) NOT NULL,
    "durationMonths" INTEGER NOT NULL,
    "cyclesUsed" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PlanHistory" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT,
    "userEmail" TEXT,
    "previousPlanId" TEXT,
    "previousPlanName" TEXT,
    "newPlanId" TEXT NOT NULL,
    "newPlanName" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
    "originalAmount" DECIMAL(10,2) NOT NULL,
    "chargedAmount" DECIMAL(10,2) NOT NULL,
    "couponId" TEXT,
    "couponCode" TEXT,
    "discountDurationMonths" INTEGER,
    "asaasSubscriptionId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SiteRegistrationHistory" (
    "id" TEXT NOT NULL,
    "normalizedDomain" TEXT NOT NULL,
    "rawUrl" TEXT NOT NULL,
    "workspaceId" TEXT,
    "userId" TEXT,
    "userEmail" TEXT,
    "wordpressSiteId" TEXT,
    "sourceContext" TEXT NOT NULL DEFAULT 'WORDPRESS_SITE',
    "attemptNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ALLOWED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiteRegistrationHistory_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- 3. Alter Existing Tables (idempotent)
-- ---------------------------------------------------------------------------

ALTER TABLE "BillingCheckoutSession" ADD COLUMN IF NOT EXISTS "couponCode" TEXT;
ALTER TABLE "BillingCheckoutSession" ADD COLUMN IF NOT EXISTS "couponId" TEXT;
ALTER TABLE "BillingCheckoutSession" ADD COLUMN IF NOT EXISTS "originalAmount" DECIMAL(10,2);

ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "shortDescription" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "woocommerceLastSyncedAt" TIMESTAMP(3);
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "woocommerceProductId" INTEGER;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "woocommerceProductType" TEXT DEFAULT 'external';
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "woocommerceProductUrl" TEXT;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "wordpressSiteId" TEXT;

ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "couponId" TEXT;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "discountCyclesUsed" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "discountDurationMonths" INTEGER;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "discountedAmount" DECIMAL(10,2);
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "originalPlanAmount" DECIMAL(10,2);

ALTER TABLE "WordPressSite" ADD COLUMN IF NOT EXISTS "encryptedWooCommerceSecret" TEXT;
ALTER TABLE "WordPressSite" ADD COLUMN IF NOT EXISTS "woocommerceConsumerKey" TEXT;

ALTER TABLE "SystemSetting" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- ---------------------------------------------------------------------------
-- 4. Create Indexes (idempotent)
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS "Coupon_code_key" ON "Coupon"("code");
CREATE INDEX IF NOT EXISTS "Coupon_code_idx" ON "Coupon"("code");
CREATE INDEX IF NOT EXISTS "Coupon_active_idx" ON "Coupon"("active");

CREATE INDEX IF NOT EXISTS "CouponPlan_couponId_idx" ON "CouponPlan"("couponId");
CREATE INDEX IF NOT EXISTS "CouponPlan_planId_idx" ON "CouponPlan"("planId");
CREATE UNIQUE INDEX IF NOT EXISTS "CouponPlan_couponId_planId_key" ON "CouponPlan"("couponId", "planId");

CREATE INDEX IF NOT EXISTS "CouponRedemption_couponId_idx" ON "CouponRedemption"("couponId");
CREATE INDEX IF NOT EXISTS "CouponRedemption_workspaceId_idx" ON "CouponRedemption"("workspaceId");
CREATE INDEX IF NOT EXISTS "CouponRedemption_status_idx" ON "CouponRedemption"("status");

CREATE INDEX IF NOT EXISTS "PlanHistory_workspaceId_idx" ON "PlanHistory"("workspaceId");
CREATE INDEX IF NOT EXISTS "PlanHistory_workspaceId_createdAt_idx" ON "PlanHistory"("workspaceId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "PlanHistory_eventType_idx" ON "PlanHistory"("eventType");
CREATE INDEX IF NOT EXISTS "PlanHistory_createdAt_idx" ON "PlanHistory"("createdAt");

CREATE INDEX IF NOT EXISTS "SiteRegistrationHistory_normalizedDomain_idx" ON "SiteRegistrationHistory"("normalizedDomain");
CREATE INDEX IF NOT EXISTS "SiteRegistrationHistory_workspaceId_idx" ON "SiteRegistrationHistory"("workspaceId");
CREATE INDEX IF NOT EXISTS "SiteRegistrationHistory_status_idx" ON "SiteRegistrationHistory"("status");
CREATE INDEX IF NOT EXISTS "SiteRegistrationHistory_createdAt_idx" ON "SiteRegistrationHistory"("createdAt");

CREATE INDEX IF NOT EXISTS "Article_workspaceId_status_createdAt_idx" ON "Article"("workspaceId", "status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Article_workspaceId_processedAt_idx" ON "Article"("workspaceId", "processedAt");
CREATE INDEX IF NOT EXISTS "Article_workspaceId_sourceId_status_idx" ON "Article"("workspaceId", "sourceId", "status");
CREATE INDEX IF NOT EXISTS "Article_workspaceId_wordpressSiteId_status_idx" ON "Article"("workspaceId", "wordpressSiteId", "status");
CREATE INDEX IF NOT EXISTS "Article_workspaceId_originalPublishedAt_idx" ON "Article"("workspaceId", "originalPublishedAt");

CREATE INDEX IF NOT EXISTS "Invoice_workspaceId_createdAt_idx" ON "Invoice"("workspaceId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "Invoice_subscriptionId_status_idx" ON "Invoice"("subscriptionId", "status");

CREATE INDEX IF NOT EXISTS "Product_workspaceId_status_updatedAt_idx" ON "Product"("workspaceId", "status", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "Product_workspaceId_categoryId_status_idx" ON "Product"("workspaceId", "categoryId", "status");
CREATE INDEX IF NOT EXISTS "Product_wordpressSiteId_idx" ON "Product"("wordpressSiteId");
CREATE INDEX IF NOT EXISTS "Product_woocommerceProductId_idx" ON "Product"("woocommerceProductId");

CREATE INDEX IF NOT EXISTS "ProductOffer_workspaceId_status_price_idx" ON "ProductOffer"("workspaceId", "status", "price");
CREATE INDEX IF NOT EXISTS "ProductOffer_productId_status_price_idx" ON "ProductOffer"("productId", "status", "price");

CREATE INDEX IF NOT EXISTS "Source_workspaceId_idx" ON "Source"("workspaceId");
CREATE INDEX IF NOT EXISTS "Source_workspaceId_active_idx" ON "Source"("workspaceId", "active");
CREATE INDEX IF NOT EXISTS "Source_workspaceId_createdAt_idx" ON "Source"("workspaceId", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "SystemErrorLog_workspaceId_module_createdAt_idx" ON "SystemErrorLog"("workspaceId", "module", "createdAt" DESC);

-- ---------------------------------------------------------------------------
-- 5. Add Foreign Keys (idempotent)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Subscription_couponId_fkey') THEN
    ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_wordpressSiteId_fkey') THEN
    ALTER TABLE "Product" ADD CONSTRAINT "Product_wordpressSiteId_fkey"
      FOREIGN KEY ("wordpressSiteId") REFERENCES "WordPressSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponPlan_couponId_fkey') THEN
    ALTER TABLE "CouponPlan" ADD CONSTRAINT "CouponPlan_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponPlan_planId_fkey') THEN
    ALTER TABLE "CouponPlan" ADD CONSTRAINT "CouponPlan_planId_fkey"
      FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_couponId_fkey') THEN
    ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_workspaceId_fkey') THEN
    ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CouponRedemption_planId_fkey') THEN
    ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_planId_fkey"
      FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PlanHistory_workspaceId_fkey') THEN
    ALTER TABLE "PlanHistory" ADD CONSTRAINT "PlanHistory_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PlanHistory_couponId_fkey') THEN
    ALTER TABLE "PlanHistory" ADD CONSTRAINT "PlanHistory_couponId_fkey"
      FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

