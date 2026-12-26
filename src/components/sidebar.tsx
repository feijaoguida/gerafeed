"use client";

import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Settings,
  Rss,
  Globe,
  Sparkles,
  Image as ImageIcon,
  ShieldAlert,
  Menu,
  X,
  LogOut,
  ShoppingBag,
  ArrowDownToLine,
  Package,
  Tag,
  FileText,
  TrendingUp,
  Lock,
  Send,
  CreditCard,
  HelpCircle,
  Map,
  FileEdit,
  Clock,
  CheckCircle2,
  Bot,
  Newspaper,
} from "lucide-react";

import { ThemeToggle, ThemeToggleRow } from "@/components/theme-toggle";
import { PlanUsageCard } from "@/components/plan-usage-card";
import { Badge } from "@/components/ui/badge";
import {
  SidebarCollapsibleSection,
  SidebarItem,
  SidebarSection,
} from "@/components/layout/sidebar-primitives";
import { Logo } from "@/components/brand/logo";

export function Sidebar({
  isSuperAdmin = false,
  hasAffiliateModule = false,
  hasManualCreation = true,
  hasAutoPost = false,
  scheduledCount = 0,
}: {
  isSuperAdmin?: boolean;
  hasAffiliateModule?: boolean;
  hasManualCreation?: boolean;
  hasAutoPost?: boolean;
  scheduledCount?: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentStatus = searchParams.get("status");

  const isAffiliatesRoute = pathname.startsWith("/affiliates");
  const isSettingsRoute =
    pathname.startsWith("/settings") ||
    pathname.startsWith("/help") ||
    pathname.startsWith("/publishing/auto-post");

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isAffiliatesOpen, setIsAffiliatesOpen] = useState(isAffiliatesRoute);
  const [isSettingsOpen, setIsSettingsOpen] = useState(isSettingsRoute);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    if (isAffiliatesRoute) {
      setIsAffiliatesOpen(true);
    }
    if (isSettingsRoute) {
      setIsSettingsOpen(true);
    }
  }

  const isActive = (path: string, statusFilter?: string) => {
    if (statusFilter !== undefined) {
      return pathname === "/dashboard" && currentStatus === statusFilter;
    }
    if (path === "/dashboard") {
      return (
        pathname === "/dashboard" && (!currentStatus || currentStatus === "PENDING")
      );
    }
    return pathname.startsWith(path);
  };

  return (
    <>
      {/* Top Bar Responsiva para Celular & Tablet */}
      <header className="lg:hidden sticky top-0 z-30 h-16 px-4 bg-surface/95 backdrop-blur-md border-b border-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMobileOpen(!isMobileOpen)}
            className="p-2.5 rounded-xl bg-surface-muted/70 border border-border text-foreground hover:bg-surface-muted cursor-pointer transition-colors"
            aria-label="Alternar menu"
          >
            {isMobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Logo href="/dashboard" size="sm" priority />
        </div>
        <ThemeToggle />
      </header>

      {/* Backdrop for Mobile & Tablet */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="lg:hidden fixed inset-0 z-30 bg-black/60 backdrop-blur-sm"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed lg:static top-0 left-0 bottom-0 z-40 lg:z-auto w-72 lg:w-64 bg-surface border-r border-border flex flex-col justify-between transition-all duration-300 ease-in-out shrink-0 select-none ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-4 space-y-6 overflow-y-auto flex-1">
          {/* Brand Header com Logo Oficial */}
          <div className="flex items-center justify-between px-1 py-1">
            <div onClick={() => setIsMobileOpen(false)}>
              <Logo href="/dashboard" size="sm" priority />
            </div>
            <div className="flex items-center gap-1.5">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="lg:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-6">
            {/* Seção Principal */}
            <SidebarSection>
              <SidebarItem
                href="/dashboard"
                label="Dashboard"
                icon={<LayoutDashboard className="w-4 h-4" />}
                active={isActive("/dashboard", undefined) && !currentStatus}
                onClick={() => setIsMobileOpen(false)}
              />
              <SidebarItem
                href="/publishing"
                label="Publicar Posts"
                icon={<Send className="w-4 h-4" />}
                active={pathname === "/publishing" || pathname.startsWith("/publishing/rss") || pathname.startsWith("/publishing/affiliate")}
                onClick={() => setIsMobileOpen(false)}
              />
              <SidebarItem
                href="/publishing/manual"
                label="Criar Matéria / Pauta"
                icon={<FileEdit className="w-4 h-4 text-primary" />}
                active={isActive("/publishing/manual")}
                badge={!hasManualCreation ? "PRO" : undefined}
                onClick={() => setIsMobileOpen(false)}
              />
              <SidebarItem
                href="/articles"
                label="Minhas Postagens"
                icon={<Newspaper className="w-4 h-4" />}
                active={pathname === "/articles" && (!currentStatus || currentStatus === "PENDING" || currentStatus === "ALL" || currentStatus === "REJECTED")}
                onClick={() => setIsMobileOpen(false)}
              />
              <SidebarItem
                href="/articles?status=SCHEDULED"
                label="Agendadas"
                icon={<Clock className="w-4 h-4 text-purple-500" />}
                active={pathname === "/articles" && currentStatus === "SCHEDULED"}
                badge={scheduledCount > 0 ? String(scheduledCount) : undefined}
                onClick={() => setIsMobileOpen(false)}
              />
              <SidebarItem
                href="/articles?status=PUBLISHED"
                label="Publicadas"
                icon={<CheckCircle2 className="w-4 h-4 text-[#00C2A8]" />}
                active={pathname === "/articles" && currentStatus === "PUBLISHED"}
                onClick={() => setIsMobileOpen(false)}
              />
              <SidebarItem
                href="/onboarding"
                label="Guia Inicial"
                icon={<Map className="w-4 h-4 text-emerald-500" />}
                active={isActive("/onboarding")}
                onClick={() => setIsMobileOpen(false)}
              />
            </SidebarSection>

            {/* Módulo de Afiliados (Colapsável) */}
            <SidebarCollapsibleSection
              icon={<ShoppingBag className="w-3.5 h-3.5 text-[#00C2A8]" />}
              label="Afiliados"
              badge={
                !hasAffiliateModule ? (
                  <Badge variant="warning" size="sm">
                    PRO
                  </Badge>
                ) : undefined
              }
              isOpen={isAffiliatesOpen}
              onToggle={() => setIsAffiliatesOpen((prev) => !prev)}
              hasActiveChild={isAffiliatesRoute}
            >
              {hasAffiliateModule ? (
                <>
                  <SidebarItem
                    href="/affiliates/import"
                    label="Importar Produto"
                    icon={<ArrowDownToLine className="w-4 h-4" />}
                    active={isActive("/affiliates/import")}
                    onClick={() => setIsMobileOpen(false)}
                  />
                  <SidebarItem
                    href="/affiliates/products"
                    label="Catálogo de Produtos"
                    icon={<Package className="w-4 h-4" />}
                    active={isActive("/affiliates/products")}
                    onClick={() => setIsMobileOpen(false)}
                  />
                  <SidebarItem
                    href="/affiliates/offers"
                    label="Ofertas"
                    icon={<Tag className="w-4 h-4" />}
                    active={isActive("/affiliates/offers")}
                    onClick={() => setIsMobileOpen(false)}
                  />
                  <SidebarItem
                    href="/affiliates/prompts"
                    label="Prompts Afiliados"
                    icon={<FileText className="w-4 h-4" />}
                    active={isActive("/affiliates/prompts")}
                    onClick={() => setIsMobileOpen(false)}
                  />
                  <SidebarItem
                    href="/affiliates/dashboard"
                    label="Analytics Afiliados"
                    icon={<TrendingUp className="w-4 h-4" />}
                    active={isActive("/affiliates/dashboard")}
                    onClick={() => setIsMobileOpen(false)}
                  />
                </>
              ) : (
                <SidebarItem
                  href="/settings/billing/upgrade"
                  label="Módulo Afiliados"
                  icon={<Lock className="w-4 h-4 text-amber-500" />}
                  badge={
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold uppercase">
                      Upgrade
                    </span>
                  }
                  onClick={() => setIsMobileOpen(false)}
                />
              )}
            </SidebarCollapsibleSection>

            {/* Configurações (Colapsável e Organizada em Subgrupos) */}
            <SidebarCollapsibleSection
              icon={<Settings className="w-3.5 h-3.5 text-muted-foreground" />}
              label="Configurações"
              isOpen={isSettingsOpen}
              onToggle={() => setIsSettingsOpen((prev) => !prev)}
              hasActiveChild={isSettingsRoute}
            >
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 px-3 pt-1.5 pb-0.5">
                  Integrações &amp; IA
                </div>
                <SidebarItem
                  href="/settings/sources"
                  label="Fontes RSS"
                  icon={<Rss className="w-4 h-4 text-primary" />}
                  active={isActive("/settings/sources")}
                  onClick={() => setIsMobileOpen(false)}
                />
                <SidebarItem
                  href="/publishing/auto-post"
                  label="Autopostagem RSS"
                  icon={<Bot className="w-4 h-4 text-purple-500" />}
                  active={isActive("/publishing/auto-post")}
                  badge={!hasAutoPost ? "PRO" : undefined}
                  onClick={() => setIsMobileOpen(false)}
                />
                <SidebarItem
                  href="/settings/wordpress"
                  label="WordPress"
                  icon={<Globe className="w-4 h-4 text-[#38BDF8]" />}
                  active={isActive("/settings/wordpress")}
                  onClick={() => setIsMobileOpen(false)}
                />
                <SidebarItem
                  href="/settings/ai"
                  label="Inteligência Artificial"
                  icon={<Sparkles className="w-4 h-4 text-[#C084FC]" />}
                  active={isActive("/settings/ai")}
                  onClick={() => setIsMobileOpen(false)}
                />
                <SidebarItem
                  href="/settings/images"
                  label="Estratégia de Imagens"
                  icon={<ImageIcon className="w-4 h-4 text-[#8B5CF6]" />}
                  active={isActive("/settings/images")}
                  onClick={() => setIsMobileOpen(false)}
                />
              </div>

              <div className="space-y-1 pt-2 mt-1 border-t border-border/60">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 px-3 pt-0.5 pb-0.5">
                  Conta &amp; Suporte
                </div>
                <SidebarItem
                  href="/settings/billing"
                  label="Plano & Cobrança"
                  icon={<CreditCard className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
                  active={isActive("/settings/billing")}
                  onClick={() => setIsMobileOpen(false)}
                />
                <SidebarItem
                  href="/help"
                  label="Central de Ajuda"
                  icon={<HelpCircle className="w-4 h-4 text-blue-500 dark:text-blue-400" />}
                  active={isActive("/help")}
                  onClick={() => setIsMobileOpen(false)}
                />
              </div>
            </SidebarCollapsibleSection>

            {/* Tema e Governança */}
            <div className="pt-2 border-t border-border space-y-1">
              <ThemeToggleRow />
            </div>

            {/* Link para Backoffice SuperAdmin */}
            {isSuperAdmin && (
              <div className="pt-2 border-t border-border">
                <Link
                  href="/backoffice"
                  onClick={() => setIsMobileOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors"
                >
                  <ShieldAlert className="w-4 h-4 text-amber-500" />
                  <span>Superadmin Backoffice</span>
                </Link>
              </div>
            )}

            {/* Logout */}
            <div className="pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>Sair do Sistema</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Plan Usage Card & Footer */}
        <div className="p-4 border-t border-border space-y-3 bg-surface-muted/30">
          <PlanUsageCard />
          <div className="flex items-center justify-between text-[11px] pt-1 text-muted-foreground">
            <span className="font-heading font-medium">GeraFeed v1.0</span>
            <span>Seguro & Criptografado</span>
          </div>
        </div>
      </aside>
    </>
  );
}
