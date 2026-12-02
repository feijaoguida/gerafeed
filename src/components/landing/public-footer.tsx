"use client";

import Link from "next/link";
import { Mail } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { siteConfig } from "@/lib/site-config";
import { trackEvent } from "@/lib/analytics";
import { InstagramIcon, WhatsAppIcon } from "@/components/icons/social-icons";

interface PublicFooterProps {
  currentYear?: number;
}

export function PublicFooter({ currentYear }: PublicFooterProps) {
  const year = currentYear || new Date().getFullYear();

  const handleOpenConsent = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("open-consent-preferences"));
    }
  };

  return (
    <footer className="border-t border-border bg-surface py-16 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 mb-12">
          {/* Coluna 1: Marca & Propósito */}
          <div className="lg:col-span-2 space-y-4">
            <Logo href="/" size="md" />
            <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
              Plataforma de curadoria e automação editorial assistida por inteligência artificial. Conecte feeds RSS, extraia matérias factuais e publique no WordPress com controle humano integral.
            </p>
            <div className="text-xs text-muted-foreground font-medium">
              <span>Conteúdo que flui. Inteligência que publica.</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <a
                href={siteConfig.social.instagram.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Instagram ${siteConfig.social.instagram.handle}`}
                onClick={() =>
                  trackEvent("cta_click", {
                    cta_location: "footer_instagram",
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-surface-muted/50 hover:bg-surface-muted hover:border-pink-500/40 text-xs font-medium text-foreground transition-colors"
              >
                <InstagramIcon className="w-3.5 h-3.5 text-pink-500" />
                <span>{siteConfig.social.instagram.handle}</span>
              </a>
              <a
                href={siteConfig.contact.whatsapp.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`WhatsApp ${siteConfig.contact.whatsapp.display}`}
                onClick={() =>
                  trackEvent("cta_click", {
                    cta_location: "footer_whatsapp",
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs font-medium text-emerald-700 dark:text-emerald-300 transition-colors"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                <span>{siteConfig.contact.whatsapp.display}</span>
              </a>
              <a
                href={`mailto:${siteConfig.contact.email}`}
                aria-label={`Enviar e-mail para ${siteConfig.contact.email}`}
                onClick={() =>
                  trackEvent("cta_click", {
                    cta_location: "footer_email",
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-surface-muted/50 hover:bg-surface-muted hover:border-primary/40 text-xs font-medium text-foreground transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-primary" />
                <span>{siteConfig.contact.email}</span>
              </a>
            </div>
          </div>

          {/* Coluna 2: Soluções */}
          <div>
            <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-foreground mb-4">
              Soluções
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/demonstracao" className="text-muted-foreground hover:text-foreground transition-colors">
                  Demonstração &amp; Telas
                </Link>
              </li>
              <li>
                <Link href="/como-funciona" className="text-muted-foreground hover:text-foreground transition-colors">
                  Como Funciona
                </Link>
              </li>
              <li>
                <Link href="/automacao-wordpress" className="text-muted-foreground hover:text-foreground transition-colors">
                  Automação WordPress
                </Link>
              </li>
              <li>
                <Link href="/rss-para-wordpress" className="text-muted-foreground hover:text-foreground transition-colors">
                  RSS para WordPress
                </Link>
              </li>
              <li>
                <Link href="/curadoria-de-conteudo-com-ia" className="text-muted-foreground hover:text-foreground transition-colors">
                  Curadoria com IA
                </Link>
              </li>
            </ul>
          </div>

          {/* Coluna 3: Segmentos */}
          <div>
            <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-foreground mb-4">
              Segmentos
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/para-agencias" className="text-muted-foreground hover:text-foreground transition-colors">
                  Para Agências
                </Link>
              </li>
              <li>
                <Link href="/para-portais-de-noticias" className="text-muted-foreground hover:text-foreground transition-colors">
                  Portais de Notícias
                </Link>
              </li>
              <li>
                <Link href="/#funcionalidades" className="text-muted-foreground hover:text-foreground transition-colors">
                  Funcionalidades
                </Link>
              </li>
              <li>
                <Link href="/#precos" className="text-muted-foreground hover:text-foreground transition-colors">
                  Planos & Preços
                </Link>
              </li>
            </ul>
          </div>

          {/* Coluna 4: Recursos & Conta */}
          <div>
            <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-foreground mb-4">
              Recursos & Conta
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/blog" className="text-muted-foreground hover:text-foreground transition-colors">
                  Blog & Guias
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="text-muted-foreground hover:text-foreground transition-colors">
                  Dúvidas Frequentes
                </Link>
              </li>
              <li>
                <Link href="/contato" className="text-muted-foreground hover:text-foreground transition-colors">
                  Fale Conosco
                </Link>
              </li>
              <li>
                <Link href="/login" className="text-muted-foreground hover:text-foreground transition-colors">
                  Acessar Painel
                </Link>
              </li>
              <li>
                <Link href="/register" className="text-muted-foreground hover:text-foreground transition-colors">
                  Criar Conta Grátis
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleOpenConsent}
                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer text-left"
                >
                  Preferências de Cookies
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Linha inferior */}
        <div className="pt-8 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>© {year} GeraFeed. Todos os direitos reservados.</p>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <a
              href={siteConfig.contact.whatsapp.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              WhatsApp {siteConfig.contact.whatsapp.display} ({siteConfig.contact.whatsapp.handle})
            </a>
            <a
              href={`mailto:${siteConfig.contact.email}`}
              className="hover:text-foreground transition-colors"
            >
              {siteConfig.contact.email}
            </a>
            <a
              href={siteConfig.social.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground transition-colors"
            >
              Instagram
            </a>
            <button
              type="button"
              onClick={handleOpenConsent}
              className="hover:text-foreground transition-colors cursor-pointer"
            >
              Privacidade & Cookies
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
