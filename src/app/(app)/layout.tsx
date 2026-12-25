import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { auth, DEFAULT_WORKSPACE_ID } from "@/auth";
import {
  BillingService,
  AFFILIATE_FEATURES,
  PUBLISHING_FEATURES,
  AUTOMATION_FEATURES,
} from "@/lib/billing";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Layout da área autenticada.
 * Renderiza a Sidebar apenas para rotas protegidas e provê o container com transição de tema claro/escuro.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  // Guarda server-side estrita de autenticação
  if (!session?.user?.id) {
    redirect("/login");
  }

  const isSuperAdmin = Boolean(session.user.isSuperAdmin);
  const workspaceId =
    session.user.workspaceId || session.workspaceId || DEFAULT_WORKSPACE_ID;

  let hasAffiliateModule = false;
  let hasManualCreation = false;
  let hasAutoPost = false;
  let scheduledCount = 0;
  try {
    [hasAffiliateModule, hasManualCreation, hasAutoPost, scheduledCount] = await Promise.all([
      BillingService.hasFeature(workspaceId, AFFILIATE_FEATURES.MODULE),
      BillingService.hasFeature(
        workspaceId,
        PUBLISHING_FEATURES.MANUAL_CREATION
      ),
      BillingService.hasFeature(
        workspaceId,
        AUTOMATION_FEATURES.AUTO_POST_ENABLED
      ),
      prisma.article.count({
        where: { workspaceId, status: "SCHEDULED" },
      }),
    ]);
  } catch {
    hasAffiliateModule = false;
    hasManualCreation = false;
    hasAutoPost = false;
    scheduledCount = 0;
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-background text-foreground transition-colors duration-200 overflow-x-hidden">
      <Suspense
        fallback={
          <div className="hidden lg:block w-64 bg-surface border-r border-border shrink-0" />
        }
      >
        <Sidebar
          isSuperAdmin={isSuperAdmin}
          hasAffiliateModule={hasAffiliateModule}
          hasManualCreation={hasManualCreation}
          hasAutoPost={hasAutoPost}
          scheduledCount={scheduledCount}
        />
      </Suspense>
      <main className="flex-1 min-w-0 w-full flex flex-col">{children}</main>
    </div>
  );
}
