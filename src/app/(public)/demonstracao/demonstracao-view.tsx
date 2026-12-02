"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileEdit,
  Globe,
  Image as ImageIcon,
  Key,
  Layers,
  Mic,
  Monitor,
  Play,
  Rss,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  Sparkles,
  Upload,
  Video,
  Zap,
  Check,
  ExternalLink,
  Search,
  Lock,
} from "lucide-react";

import { PublicHeader } from "@/components/landing/public-header";
import { PublicFooter } from "@/components/landing/public-footer";
import { PricingCarousel } from "@/components/landing/pricing-carousel";
import { WhatsAppFloat } from "@/components/landing/whatsapp-float";
import { BrandDecoration } from "@/components/design-system/brand-decoration";
import { Badge } from "@/components/ui/badge";
import { trackEvent } from "@/lib/analytics";
import type { PublicPlan } from "@/lib/public-plans";

interface DemonstracaoViewProps {
  plans?: PublicPlan[];
}

type ScreenId =
  | "manual"
  | "queue"
  | "editor"
  | "ai-settings"
  | "wordpress"
  | "affiliates";

interface ScreenTab {
  id: ScreenId;
  label: string;
  shortTitle: string;
  urlPath: string;
  badge: string;
  summary: string;
  highlights: string[];
  icon: React.ReactNode;
}

const SCREEN_TABS: ScreenTab[] = [
  {
    id: "manual",
    label: "1. Criar Matéria Multimídia",
    shortTitle: "Criar Matéria (Texto, Vídeo & Áudio MP3)",
    urlPath: "app.gerafeed.com.br/publishing/manual",
    badge: "Texto • YouTube • Instagram • MP3",
    summary:
      "Produza reportagens autorais colando uma pauta em texto, enviando um link do YouTube ou Instagram Reels, ou gravando/enviando um áudio MP3.",
    highlights: [
      "5 níveis de atuação da IA: Formatar (0% alteração), Leve, Média, Grande ou Resumo (Curto/Médio/Longo).",
      "Extrai transcrições do YouTube/Reels e áudio MP3 (Groq Whisper ou Gemini Multimodal).",
      "Upload de fotos para o corpo com legenda + criação de capa inédita com IA.",
    ],
    icon: <FileEdit className="w-4 h-4" />,
  },
  {
    id: "queue",
    label: "2. Fila de Curadoria RSS",
    shortTitle: "Central de Notícias & Scraping Factual",
    urlPath: "app.gerafeed.com.br/articles",
    badge: "Feeds RSS + Scraping Integral",
    summary:
      "Acompanhe todas as notícias coletadas dos seus feeds RSS em uma fila limpa, com filtros por portal de destino, fonte e período.",
    highlights: [
      "Não usa apenas o resumo curto do RSS: o scraper lê o texto completo da fonte original.",
      "Avaliação automática de relevância (Score IA) alinhada ao nicho do seu portal.",
      "Geração em 1 clique com proteção contra alucinações e crédito formal da fonte.",
    ],
    icon: <Rss className="w-4 h-4" />,
  },
  {
    id: "editor",
    label: "3. Editor Visual & Capa",
    shortTitle: "Revisão Humana, SEO Yoast & Imagens",
    urlPath: "app.gerafeed.com.br/articles/revisao",
    badge: "Controle Humano 100%",
    summary:
      "Nada vai ao ar sem você aprovar. Revise título, HTML estruturado, metadados Yoast SEO, categoria WordPress e imagem de destaque antes de publicar.",
    highlights: [
      "Compare e escolha entre Imagem gerada por IA, Processada via Sharp (anti-plágio) ou Original com crédito.",
      "Sugestão automática de categoria sincronizada com seu WordPress e tags SEO.",
      "Publique direto no ar ou envie como rascunho em 1 clique via REST API.",
    ],
    icon: <Sliders className="w-4 h-4" />,
  },
  {
    id: "ai-settings",
    label: "4. Central de Chaves de IA",
    shortTitle: "Configuração de Texto, Imagens, Áudio e Nicho",
    urlPath: "app.gerafeed.com.br/settings/ai",
    badge: "Criptografia AES-256-GCM",
    summary:
      "Conecte sua conta de IA favorita com liberdade total — incluindo opções gratuitas para texto, geração de capa e transcrição de áudio.",
    highlights: [
      "Texto: OpenAI, Google Gemini, Anthropic Claude, OpenRouter e DeepSeek.",
      "Imagens: Pollinations.ai (gratuito sem chave), Hugging Face FLUX, DALL-E 3, Imagen 3 e OpenRouter.",
      "Áudio & Vídeo: Groq Whisper gratuito, Gemini Multimodal (YouTube sem legenda) e Supadata opcional.",
    ],
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: "wordpress",
    label: "5. Multi-Sites WordPress",
    shortTitle: "Conexão Direta via REST API Oficial",
    urlPath: "app.gerafeed.com.br/settings/wordpress",
    badge: "Sem Plugins Pesados",
    summary:
      "Gerencie 1 ou dezenas de portais WordPress no mesmo painel usando Application Passwords oficiais do próprio WordPress.",
    highlights: [
      "Sincronização instantânea de categorias de cada portal conectado.",
      "Associe feeds RSS e tons editoriais diferentes para cada site.",
      "Suporte opcional a credenciais WooCommerce para publicar produtos de afiliados.",
    ],
    icon: <Globe className="w-4 h-4" />,
  },
  {
    id: "affiliates",
    label: "6. Afiliados & Reviews",
    shortTitle: "Importação de Produtos & Conteúdo Comercial",
    urlPath: "app.gerafeed.com.br/publishing/affiliate",
    badge: "Monetização Inteligente",
    summary:
      "Importe produtos de afiliados do Mercado Livre, controle ofertas e crie Reviews, Comparativos e Guias de Compra com rastreamento de cliques.",
    highlights: [
      "Extração rápida de nome, fotos, especificações e preços a partir da URL do produto.",
      "4 formatos comerciais: Review Individual, Comparativo, Melhores Produtos e Guia de Compra.",
      "Inserção de caixas de oferta também dentro de notícias RSS comuns + painel de cliques.",
    ],
    icon: <ShoppingBag className="w-4 h-4" />,
  },
];

const DEMO_FAQS = [
  {
    q: "1. É difícil configurar o GeraFeed pela primeira vez?",
    a: "Não. O sistema traz um Guia Inicial em 7 passos e uma Central de Ajuda com instruções clique a clique de onde gerar cada chave de API (incluindo opções 100% gratuitas) e como criar a Senha de Aplicação no seu WordPress com prints reais da tela. Em menos de 10 minutos você já publica sua primeira matéria.",
  },
  {
    q: "2. Preciso pagar APIs externas caras para usar o sistema?",
    a: "Você tem flexibilidade total e pode operar até com custo zero de APIs externas: o Google AI Studio (Gemini) oferece camada gratuita para textos e transcrição de vídeos; a Pollinations.ai gera imagens 100% grátis sem precisar de chave; o Hugging Face oferece FLUX gratuito com token; e a Groq oferece Whisper gratuito para áudios MP3. Caso prefira OpenAI, Claude, DeepSeek ou OpenRouter, basta colar sua chave.",
  },
  {
    q: "3. Preciso instalar algum plugin no meu WordPress?",
    a: "Não! O GeraFeed usa a REST API oficial nativa do WordPress (versão 5.6 ou superior) com Application Passwords (Senhas de Aplicação). Isso significa zero peso extra no servidor, zero conflitos de plugins e máxima segurança, pois suas credenciais ficam criptografadas com AES-256-GCM.",
  },
  {
    q: "4. Como funciona a criação de matérias com YouTube, Instagram Reels e Áudio MP3?",
    a: "Na tela 'Criar Matéria / Pauta', você escolhe a aba Link de Vídeo ou Áudio MP3. Ao colar um link do YouTube ou Instagram Reels, ou enviar/gravar um arquivo MP3 no microfone (até 25MB), o sistema extrai a transcrição da fala e permite escolher entre 5 níveis de atuação da IA — desde 'Formatar' (que preserva 100% das suas palavras) até 'Resumo' ou 'Grande' (expansão completa).",
  },
  {
    q: "5. O conteúdo RSS copiado não dá punição de plágio no Google?",
    a: "Não copiamos feeds RSS diretamente. Primeiro, nosso motor faz o scraping factual do conteúdo integral da notícia na fonte original. Em seguida, a IA redige uma matéria nova com título magnético, subtítulos H2/H3, resumo e tags SEO alinhados ao estilo editorial do seu portal — e ainda adiciona a atribuição formal de crédito à fonte.",
  },
  {
    q: "6. O sistema publica sozinho sem eu ver ou eu tenho controle?",
    a: "Você tem controle editorial 100% humano. As matérias geradas ficam disponíveis no Editor Visual para você revisar o título, ajustar parágrafos, escolher a imagem de capa, selecionar a categoria do WordPress e decidir se publica imediatamente ou salva como rascunho no WordPress.",
  },
  {
    q: "7. Como funciona a escolha e tratamento de imagens?",
    a: "Você define uma estratégia padrão e também pode alternar matéria por matéria: (1) Gerar imagem inédita com IA nos estilos Realista, Cartoon 3D, Ilustração, Sátira/Charge ou Personalizado; (2) Processar a imagem localmente com Sharp (inversão e otimização sem custo de API); ou (3) Usar a imagem original com crédito legal. Na criação manual, você também pode subir várias fotos para o corpo da matéria com legenda.",
  },
  {
    q: "8. Posso conectar mais de um site WordPress e separar por nicho?",
    a: "Sim. Dependendo do plano escolhido, você pode conectar múltiplos portais WordPress em um único painel, sincronizar as categorias de cada um, vincular feeds RSS específicos a cada site e definir diretrizes editoriais diferentes por destino.",
  },
  {
    q: "9. Como funciona o módulo de Afiliados e WooCommerce?",
    a: "Nos planos habilitados, você importa links de produtos do Mercado Livre para o seu catálogo, cadastra ofertas e gera artigos de alta conversão (Reviews, Comparativos, Melhores Produtos e Guias de Compra) ou insere blocos de produtos dentro das notícias. Também é possível conectar as chaves REST do WooCommerce para publicar produtos direto na loja.",
  },
  {
    q: "10. Como faço a assinatura e posso cancelar quando quiser?",
    a: "Você pode escolher qualquer plano abaixo e clicar em Assinar/Contratar para criar sua conta e concluir o pagamento com segurança (ou começar grátis para testar o fluxo). Não há fidelidade nem multa: você gerencia, faz upgrade, downgrade ou cancela sua assinatura direto em Configurações → Plano & Cobrança.",
  },
];

export function DemonstracaoView({ plans }: DemonstracaoViewProps) {
  const [activeScreen, setActiveScreen] = useState<ScreenId>("manual");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const currentTab =
    SCREEN_TABS.find((t) => t.id === activeScreen) ?? SCREEN_TABS[0];

  const toggleFaq = (idx: number) => {
    setOpenFaq((prev) => (prev === idx ? null : idx));
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary selection:text-white font-sans antialiased overflow-x-hidden transition-colors duration-300">
      {/* Background Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10 opacity-70 dark:opacity-40">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-gradient-to-b from-[#2563EB]/20 via-[#7C3AED]/15 to-transparent blur-[130px] rounded-full" />
        <div className="absolute top-[45%] -left-40 w-[600px] h-[500px] bg-[#2563EB]/10 blur-[140px] rounded-full" />
        <div className="absolute top-[75%] -right-40 w-[600px] h-[500px] bg-[#7C3AED]/10 blur-[140px] rounded-full" />
      </div>

      <PublicHeader ctaLocation="header_demonstracao" />

      <main>
        {/* 1. HERO DE DEMONSTRAÇÃO */}
        <section className="relative pt-14 pb-16 md:pt-20 md:pb-24 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto text-center">
          <BrandDecoration variant="waves" />

          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider mb-6 shadow-xs">
            <Monitor className="w-3.5 h-3.5 text-[#00C2A8]" />
            <span>Tour Visual &amp; Demonstração Completa</span>
          </div>

          <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-foreground leading-[1.1] mb-6 max-w-5xl mx-auto">
            Veja o GeraFeed por Dentro:{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#00C2A8]">
              Telas, Fluxos e Funcionalidades
            </span>
          </h1>

          <p className="font-sans text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-8">
            Explore cada tela do painel antes mesmo de assinar. Entenda na prática como configurar suas chaves de IA, transformar RSS, vídeos ou áudios MP3 em artigos profissionais e publicar no WordPress em 1 clique.
          </p>

          {/* Value Bullets */}
          <div className="flex flex-wrap items-center justify-center gap-y-3 gap-x-6 text-sm text-foreground/90 mb-10 max-w-4xl mx-auto font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
              <span>Curadoria RSS + Criação Manual Multimídia</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
              <span>YouTube, Instagram Reels e Áudio MP3</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
              <span>Publicação Multi-WordPress sem plugins</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
              <span>Módulo de Afiliados integrado</span>
            </div>
          </div>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-xl mx-auto">
            <a
              href="#assinar"
              onClick={() =>
                trackEvent("cta_click", {
                  cta_location: "hero_demo_assinar",
                  page_path: "/demonstracao",
                })
              }
              className="w-full sm:w-auto py-4 px-8 rounded-2xl font-bold text-base text-white bg-gradient-to-r from-[#2563EB] to-[#7C3AED] hover:opacity-95 transition-all duration-300 shadow-xl shadow-primary/25 hover:shadow-primary/40 hover:scale-[1.02] flex items-center justify-center gap-2"
            >
              <span>Ver Planos e Fazer Assinatura</span>
              <ArrowRight className="w-5 h-5" />
            </a>
            <a
              href="#telas"
              className="w-full sm:w-auto py-4 px-6 rounded-2xl font-bold text-base text-foreground bg-surface border border-border hover:bg-surface-muted transition-all duration-200 flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 text-primary" />
              <span>Explorar Telas do Sistema</span>
            </a>
          </div>
        </section>

        {/* 2. GALERIA INTERATIVA DE TELAS DO SISTEMA */}
        <section
          id="telas"
          className="py-16 md:py-20 bg-surface-muted/40 border-y border-border scroll-mt-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center max-w-3xl mx-auto">
              <h2 className="font-heading text-xs font-bold uppercase tracking-widest text-primary mb-3">
                Showcase Interativo da Interface
              </h2>
              <p className="font-heading text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
                Navegue Pelas Principais Telas do Painel
              </p>
              <p className="font-sans text-muted-foreground text-base mt-3">
                Clique nas abas abaixo para visualizar cada módulo do sistema em funcionamento e ver o que você pode fazer em cada etapa.
              </p>
            </div>

            {/* Seletor de Telas */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {SCREEN_TABS.map((tab) => {
                const isActive = tab.id === activeScreen;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveScreen(tab.id)}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                      isActive
                        ? "bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white border-transparent shadow-md shadow-primary/20"
                        : "bg-surface text-muted-foreground border-border hover:text-foreground hover:border-primary/40"
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Área Principal: Moldura da Tela + Painel Explicativo */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Moldura de Navegador com Prévia Fiel da Tela */}
              <div className="lg:col-span-8 rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden">
                {/* Browser Top Bar */}
                <div className="px-4 py-3 bg-surface-muted/80 border-b border-border flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-rose-500/80" />
                    <span className="w-3 h-3 rounded-full bg-amber-500/80" />
                    <span className="w-3 h-3 rounded-full bg-emerald-500/80" />
                  </div>
                  <div className="flex-1 max-w-md mx-auto px-3 py-1 rounded-lg bg-surface border border-border text-[11px] font-mono text-muted-foreground truncate text-center">
                    {currentTab.urlPath}
                  </div>
                  <Badge variant="purple" size="sm" className="hidden sm:inline-flex">
                    Ao vivo no Painel
                  </Badge>
                </div>

                {/* App Shell Simulation */}
                <div className="grid grid-cols-1 md:grid-cols-12 min-h-[450px]">
                  {/* Mini Sidebar */}
                  <div className="hidden md:flex md:col-span-3 flex-col justify-between border-r border-border bg-surface-muted/20 p-3 text-[11px]">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 px-2 py-1 font-heading font-extrabold text-foreground text-sm">
                        <span className="w-5 h-5 rounded-md bg-gradient-to-br from-[#2563EB] to-[#7C3AED] flex items-center justify-center text-white text-[10px]">
                          G
                        </span>
                        GeraFeed
                      </div>
                      <div className="space-y-1">
                        {[
                          { id: "queue", label: "Publicar / Notícias" },
                          { id: "manual", label: "Criar Matéria / Pauta" },
                          { id: "editor", label: "Editor Visual" },
                          { id: "affiliates", label: "Afiliados & Ofertas" },
                          { id: "wordpress", label: "WordPress" },
                          { id: "ai-settings", label: "Inteligência Artificial" },
                        ].map((nav) => (
                          <button
                            key={nav.id}
                            type="button"
                            onClick={() => setActiveScreen(nav.id as ScreenId)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                              activeScreen === nav.id
                                ? "bg-primary/10 text-primary font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {nav.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface border border-border space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-semibold">
                        <span>Uso do Plano</span>
                        <span className="text-[#00C2A8]">Ativo</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-surface-muted overflow-hidden">
                        <div className="h-full w-2/3 bg-gradient-to-r from-[#2563EB] to-[#00C2A8]" />
                      </div>
                    </div>
                  </div>

                  {/* Conteúdo Dinâmico da Tela Selecionada */}
                  <div className="md:col-span-9 p-5 sm:p-6 bg-background space-y-4">
                    {/* Tela 1: Criar Matéria Multimídia */}
                    {activeScreen === "manual" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                          <div>
                            <h3 className="font-heading font-bold text-sm text-foreground">
                              Criar Matéria / Pauta por Texto, Vídeo ou Áudio
                            </h3>
                            <p className="text-[11px] text-muted-foreground">
                              Escolha a origem do material e o nível de intervenção da IA
                            </p>
                          </div>
                          <Badge variant="success" size="sm">
                            Multimídia
                          </Badge>
                        </div>

                        {/* Tabs de entrada */}
                        <div className="grid grid-cols-3 gap-2">
                          <div className="p-2.5 rounded-xl border border-border bg-surface text-center text-[11px] font-medium text-muted-foreground flex items-center justify-center gap-1.5">
                            <FileEdit className="w-3.5 h-3.5" />
                            Texto / Pauta
                          </div>
                          <div className="p-2.5 rounded-xl border-2 border-primary bg-primary/10 text-center text-[11px] font-bold text-primary flex items-center justify-center gap-1.5">
                            <Video className="w-3.5 h-3.5" />
                            YouTube / Reels
                          </div>
                          <div className="p-2.5 rounded-xl border border-border bg-surface text-center text-[11px] font-medium text-muted-foreground flex items-center justify-center gap-1.5">
                            <Mic className="w-3.5 h-3.5" />
                            Áudio MP3 / Mic
                          </div>
                        </div>

                        {/* Campo Link de Vídeo */}
                        <div className="p-3.5 rounded-xl border border-border bg-surface space-y-2.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-foreground flex items-center gap-1.5">
                              <Video className="w-3.5 h-3.5 text-rose-500" />
                              Link do YouTube ou Instagram Reels
                            </span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Transcrição Extraída ✓
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <div className="flex-1 px-3 py-1.5 rounded-lg bg-surface-muted border border-border text-[11px] font-mono text-foreground truncate">
                              https://www.youtube.com/watch?v=lancamento-ia-2026
                            </div>
                            <span className="px-3 py-1.5 rounded-lg bg-primary text-white text-[11px] font-semibold">
                              Extrair
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground bg-surface-muted/50 p-2 rounded-lg border border-border/60">
                            &ldquo;[00:12] Apresentação das novas ferramentas de automação editorial com foco em velocidade e revisão humana...&rdquo;
                          </p>
                        </div>

                        {/* 4 Níveis + Resumo */}
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-foreground">
                            Nível de Complemento da IA
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10px]">
                            {[
                              { name: "Formatar", desc: "0% alteração", active: false },
                              { name: "Leve", desc: "Ajuste sutil", active: false },
                              { name: "Média", desc: "Trechos apoio", active: true },
                              { name: "Grande", desc: "Expansão total", active: false },
                              { name: "Resumo", desc: "Curto/Médio/Longo", active: false },
                            ].map((lvl) => (
                              <div
                                key={lvl.name}
                                className={`p-2 rounded-lg border text-center ${
                                  lvl.active
                                    ? "border-primary bg-primary/10 text-primary font-bold"
                                    : "border-border bg-surface text-muted-foreground"
                                }`}
                              >
                                <div>{lvl.name}</div>
                                <div className="opacity-80 font-normal">{lvl.desc}</div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Fotos + Botão Gerar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            <Upload className="w-3.5 h-3.5 text-primary" />
                            <span>2 fotos no corpo com legenda • Capa gerada por IA</span>
                          </div>
                          <span className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            Gerar Matéria e Revisar
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Tela 2: Fila de Curadoria RSS */}
                    {activeScreen === "queue" && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                          <div>
                            <h3 className="font-heading font-bold text-sm text-foreground">
                              Fila de Notícias RSS &amp; Curadoria
                            </h3>
                            <p className="text-[11px] text-muted-foreground">
                              Matérias sincronizadas aguardando geração com IA ou revisão
                            </p>
                          </div>
                          <span className="px-3 py-1.5 rounded-lg bg-primary text-white text-[11px] font-semibold">
                            Sincronizar Feeds Agora
                          </span>
                        </div>

                        {/* Filtros */}
                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div className="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-muted-foreground flex items-center justify-between">
                            <span>Portal: TechNoticias</span>
                            <ChevronDown className="w-3 h-3" />
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-muted-foreground flex items-center justify-between">
                            <span>Fonte: Todas (8)</span>
                            <ChevronDown className="w-3 h-3" />
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-muted-foreground flex items-center gap-1.5">
                            <Search className="w-3 h-3" />
                            <span>Filtrar por data</span>
                          </div>
                        </div>

                        {/* Cards da Fila */}
                        <div className="space-y-2.5">
                          {[
                            {
                              title:
                                "Mercado brasileiro de tecnologia cresce 14% e impulsiona investimentos em IA",
                              source: "Portal InfoTech",
                              score: "Score 9.6",
                              status: "Pronta para Revisar",
                              statusVariant: "purple" as const,
                            },
                            {
                              title:
                                "Nova atualização do WordPress aprimora desempenho de APIs e segurança",
                              source: "WP Journal",
                              score: "Score 9.2",
                              status: "Aguardando IA",
                              statusVariant: "warning" as const,
                            },
                            {
                              title:
                                "Guia de boas práticas para Google Discover e SEO editorial em 2026",
                              source: "Search Brasil",
                              score: "Score 9.8",
                              status: "Publicado no WP",
                              statusVariant: "success" as const,
                            },
                          ].map((art, i) => (
                            <div
                              key={i}
                              className="p-3.5 rounded-xl border border-border bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge variant={art.statusVariant} size="sm">
                                    {art.status}
                                  </Badge>
                                  <span className="text-[10px] text-muted-foreground font-medium">
                                    {art.source} • {art.score}
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-foreground">
                                  {art.title}
                                </p>
                              </div>
                              <span className="px-3 py-1.5 rounded-lg border border-primary/30 bg-primary/10 text-primary text-[11px] font-bold shrink-0 text-center">
                                {i === 1 ? "Gerar com IA" : "Revisar & Publicar"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tela 3: Editor Visual & Capa */}
                    {activeScreen === "editor" && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                          <div>
                            <h3 className="font-heading font-bold text-sm text-foreground">
                              Revisão Editorial, SEO Yoast &amp; Mídia
                            </h3>
                            <p className="text-[11px] text-muted-foreground">
                              Edite o conteúdo antes de enviar para o WordPress
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1.5 rounded-lg border border-border bg-surface text-[11px] font-medium">
                              Salvar Rascunho
                            </span>
                            <span className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white text-[11px] font-bold">
                              Publicar no WordPress ✓
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                          <div className="sm:col-span-7 space-y-2.5">
                            <div className="p-2.5 rounded-lg border border-border bg-surface">
                              <span className="text-[10px] uppercase font-bold text-muted-foreground">
                                Título Otimizado
                              </span>
                              <p className="text-xs font-bold text-foreground mt-0.5">
                                Como a Inteligência Artificial Está Acelerando Redações Digitais com Controle Humano
                              </p>
                            </div>
                            <div className="p-3 rounded-lg border border-border bg-surface space-y-1.5 text-[11px] text-muted-foreground">
                              <span className="text-[10px] uppercase font-bold text-muted-foreground">
                                Corpo HTML Estruturado (&lt;p&gt;, &lt;h2&gt;, &lt;ul&gt;)
                              </span>
                              <p className="text-foreground/90">
                                <strong>&lt;h2&gt;Eficiência com responsabilidade jornalística&lt;/h2&gt;</strong>
                              </p>
                              <p>
                                Portais de conteúdo estão combinando extração factual de fontes com revisão humana rápida para manter consistência diária...
                              </p>
                              <p className="text-[10px] text-primary">
                                Fonte Original: Portal InfoTech (Crédito automático incluído)
                              </p>
                            </div>
                          </div>

                          <div className="sm:col-span-5 space-y-2.5">
                            <div className="p-2.5 rounded-lg border border-border bg-surface space-y-2">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-bold text-foreground">
                                  Imagem de Destaque
                                </span>
                                <Badge variant="purple" size="sm">
                                  IA FLUX Gerada
                                </Badge>
                              </div>
                              <div className="h-24 rounded-lg bg-gradient-to-br from-[#2563EB]/20 via-[#7C3AED]/20 to-[#00C2A8]/20 border border-primary/20 flex flex-col items-center justify-center text-center p-2">
                                <ImageIcon className="w-6 h-6 text-primary mb-1" />
                                <span className="text-[10px] font-medium text-foreground">
                                  Capa Realista (16:9) • Sem Direitos Autorais
                                </span>
                              </div>
                            </div>

                            <div className="p-2.5 rounded-lg border border-border bg-surface space-y-1 text-[10px]">
                              <span className="font-bold text-foreground">
                                SEO Yoast &amp; Destino WP
                              </span>
                              <div className="text-muted-foreground">
                                Portal: <strong className="text-foreground">TechDiário.com.br</strong>
                              </div>
                              <div className="text-muted-foreground">
                                Categoria: <strong className="text-foreground">Inovação &amp; IA</strong>
                              </div>
                              <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Palavra-chave foco &amp; Meta Description preenchidas ✓
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tela 4: Central de Configurações de IA */}
                    {activeScreen === "ai-settings" && (
                      <div className="space-y-4">
                        <div className="border-b border-border pb-3">
                          <h3 className="font-heading font-bold text-sm text-foreground">
                            Configurações de Inteligência Artificial
                          </h3>
                          <p className="text-[11px] text-muted-foreground">
                            4 abas dedicadas com criptografia AES-256-GCM e botão de teste imediato
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {[
                            { label: "Conexão & Provedor (Texto)", active: true },
                            { label: "IA de Imagens", active: false },
                            { label: "Áudio & Vídeo", active: false },
                            { label: "Prompt Editorial & Nichos", active: false },
                          ].map((t) => (
                            <span
                              key={t.label}
                              className={`px-2.5 py-1 rounded-lg border font-medium ${
                                t.active
                                  ? "bg-primary/10 border-primary/40 text-primary font-bold"
                                  : "bg-surface border-border text-muted-foreground"
                              }`}
                            >
                              {t.label}
                            </span>
                          ))}
                        </div>

                        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-500" />
                            <span>
                              Provedor Ativo: <strong>GOOGLE GEMINI</strong> (Conectado e Validado)
                            </span>
                          </div>
                          <span className="px-2.5 py-1 rounded-md border border-border bg-surface text-[11px] font-medium">
                            Testar Conexão
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                          <div className="p-3 rounded-xl border border-border bg-surface space-y-1">
                            <span className="font-bold text-foreground">
                              Provedores de Texto Suportados
                            </span>
                            <p className="text-muted-foreground">
                              OpenAI (GPT-4o / mini), Google Gemini, Anthropic Claude, OpenRouter e DeepSeek.
                            </p>
                          </div>
                          <div className="p-3 rounded-xl border border-border bg-surface space-y-1">
                            <span className="font-bold text-foreground">
                              Imagens &amp; Áudio Flexíveis
                            </span>
                            <p className="text-muted-foreground">
                              Reaproveite a chave principal ou use Pollinations (sem chave), Hugging Face FLUX e Groq Whisper grátis.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tela 5: Multi-Destinos WordPress */}
                    {activeScreen === "wordpress" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                          <div>
                            <h3 className="font-heading font-bold text-sm text-foreground">
                              Destinos WordPress &amp; REST API
                            </h3>
                            <p className="text-[11px] text-muted-foreground">
                              Gerencie múltiplos sites com sincronização de categorias em 1 clique
                            </p>
                          </div>
                          <Badge variant="success" size="sm">
                            SSL + REST API
                          </Badge>
                        </div>

                        <div className="rounded-xl overflow-hidden border border-border bg-black/5 dark:bg-white/5 shadow-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/help/wordpress/wp-pass-3.png"
                            alt="Tela real do modal de cadastro de site WordPress no GeraFeed"
                            className="w-full h-auto max-h-[300px] object-contain mx-auto"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground bg-surface p-2.5 rounded-lg border border-border">
                          <span>Captura real do modal &ldquo;Adicionar Novo Site WordPress&rdquo;</span>
                          <span className="text-[#00C2A8] font-semibold">
                            Application Password Criptografada ✓
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Tela 6: Afiliados & Reviews */}
                    {activeScreen === "affiliates" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-border pb-3">
                          <div>
                            <h3 className="font-heading font-bold text-sm text-foreground">
                              Assistente de Conteúdo Comercial de Afiliados
                            </h3>
                            <p className="text-[11px] text-muted-foreground">
                              Gere artigos de conversão ancorados em ofertas reais do seu catálogo
                            </p>
                          </div>
                          <Badge variant="purple" size="sm">
                            Alta Conversão
                          </Badge>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          {[
                            { title: "Review de Produto", active: true },
                            { title: "Comparativo (X vs Y)", active: false },
                            { title: "Melhores Produtos", active: false },
                            { title: "Guia de Compra", active: false },
                          ].map((tpl) => (
                            <div
                              key={tpl.title}
                              className={`p-2.5 rounded-xl border text-center font-semibold ${
                                tpl.active
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border bg-surface text-muted-foreground"
                              }`}
                            >
                              {tpl.title}
                            </div>
                          ))}
                        </div>

                        <div className="p-3.5 rounded-xl border border-border bg-surface space-y-2 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-foreground">
                              Produto Importado do Mercado Livre
                            </span>
                            <span className="text-[#00C2A8] font-bold">
                              Link Rastreado Ativo
                            </span>
                          </div>
                          <div className="flex items-center justify-between p-2.5 rounded-lg bg-surface-muted/40 border border-border">
                            <div>
                              <p className="font-semibold text-foreground">
                                Fone Bluetooth ANC Studio Pro
                              </p>
                              <p className="text-muted-foreground">
                                Preço capturado: R$ 489,90 • 142 cliques este mês
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-md bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white font-bold">
                              Gerar Review IA
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Painel Lateral Explicativo da Tela Selecionada */}
              <div className="lg:col-span-4 p-6 sm:p-8 rounded-2xl bg-surface border border-border shadow-xs space-y-5">
                <div className="space-y-2">
                  <Badge variant="default" size="sm">
                    {currentTab.badge}
                  </Badge>
                  <h3 className="font-heading text-xl font-bold text-foreground leading-snug">
                    {currentTab.shortTitle}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {currentTab.summary}
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-border">
                  <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-foreground">
                    O que você faz nesta tela
                  </h4>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-foreground/90">
                    {currentTab.highlights.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-border space-y-3">
                  <a
                    href="#assinar"
                    onClick={() =>
                      trackEvent("cta_click", {
                        cta_location: `demo_screen_${activeScreen}`,
                        page_path: "/demonstracao",
                      })
                    }
                    className="w-full py-3 px-5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#2563EB] to-[#7C3AED] hover:opacity-95 transition-all flex items-center justify-center gap-2 shadow-md shadow-primary/20"
                  >
                    <span>Quero Usar Esta Funcionalidade</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <p className="text-[11px] text-center text-muted-foreground">
                    Veja os planos disponíveis abaixo ou comece grátis.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. PASSO A PASSO DO ZERO À PUBLICAÇÃO */}
        <section className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <h2 className="font-heading text-xs font-bold uppercase tracking-widest text-primary mb-3">
              Do Zero ao Primeiro Artigo
            </h2>
            <p className="font-heading text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
              Como Configurar e Usar o Sistema em 4 Etapas Simples
            </p>
            <p className="font-sans text-muted-foreground text-base mt-3">
              Todo novo usuário recebe acesso imediato ao Guia Inicial em 7 passos e à Central de Ajuda ilustrada dentro do painel.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: "01",
                icon: <Key className="w-5 h-5 text-primary" />,
                title: "Conecte suas Chaves de IA",
                desc: "Escolha OpenAI, Gemini (tem opção grátis), Claude, OpenRouter ou DeepSeek. Para imagens e áudio, use Pollinations/Groq gratuitos ou reaproveite sua chave.",
              },
              {
                step: "02",
                icon: <Globe className="w-5 h-5 text-[#7C3AED]" />,
                title: "Vincule seu WordPress",
                desc: "Gere uma Application Password no painel do seu WordPress em 30 segundos, cadastre a URL com HTTPS no GeraFeed e sincronize suas categorias.",
              },
              {
                step: "03",
                icon: <Layers className="w-5 h-5 text-[#00C2A8]" />,
                title: "Escolha RSS, Vídeo, Áudio ou Texto",
                desc: "Monitore feeds RSS automáticos ou use o criador manual para transformar texto, YouTube, Instagram Reels ou áudio MP3 em notícia completa.",
              },
              {
                step: "04",
                icon: <Zap className="w-5 h-5 text-amber-500" />,
                title: "Revise e Publique em 1 Clique",
                desc: "Confira o artigo no editor visual, ajuste capa e SEO Yoast e despache direto para o WordPress como rascunho ou post publicado.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-3 hover:border-primary/40 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-surface-muted flex items-center justify-center border border-border">
                    {item.icon}
                  </div>
                  <span className="font-heading text-2xl font-black text-muted-foreground/30">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-heading text-base font-bold text-foreground">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. CAPACIDADES DETALHADAS */}
        <section className="py-20 bg-surface-muted/40 border-y border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <h2 className="font-heading text-xs font-bold uppercase tracking-widest text-primary mb-3">
                Por Que Escolher o GeraFeed
              </h2>
              <p className="font-heading text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
                Recursos Pensados Para Escalar Portais de Verdade
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                {
                  icon: <Cpu className="w-5 h-5 text-primary" />,
                  title: "Scraping Factual Integral",
                  desc: "Diferente de importadores de RSS que só copiam 2 linhas, o GeraFeed lê a matéria original completa para que a IA escreva com precisão factual.",
                },
                {
                  icon: <Video className="w-5 h-5 text-[#7C3AED]" />,
                  title: "Transcrição de Vídeos & MP3",
                  desc: "Transforme lives, entrevistas, podcasts, YouTube e Instagram Reels em artigos estruturados, usando Groq Whisper ou Gemini Multimodal.",
                },
                {
                  icon: <ImageIcon className="w-5 h-5 text-[#00C2A8]" />,
                  title: "Capas Únicas ou Tratamento Sharp",
                  desc: "Gere imagens exclusivas com IA (FLUX, DALL-E 3, Imagen 3) em vários estilos visuais ou reprocessamento local para evitar problemas autorais.",
                },
                {
                  icon: <Lock className="w-5 h-5 text-amber-500" />,
                  title: "Credenciais Criptografadas",
                  desc: "Suas chaves de API e senhas de aplicação do WordPress são protegidas no servidor com criptografia autenticada AES-256-GCM e nunca chegam ao navegador.",
                },
                {
                  icon: <ShoppingBag className="w-5 h-5 text-primary" />,
                  title: "Monetização & Rastreamento",
                  desc: "Importe produtos do Mercado Livre, gere reviews e comparativos completos ou insira caixas de oferta dentro das notícias com analytics de cliques.",
                },
                {
                  icon: <ExternalLink className="w-5 h-5 text-[#00C2A8]" />,
                  title: "SEO Yoast & Atribuição Legal",
                  desc: "Cada artigo já sai com palavra-chave foco, meta title, meta description, tags e crédito formal ao veículo de origem.",
                },
              ].map((feat, idx) => (
                <div
                  key={idx}
                  className="p-6 rounded-2xl bg-surface border border-border shadow-xs space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center border border-primary/15">
                    {feat.icon}
                  </div>
                  <h3 className="font-heading text-base font-bold text-foreground">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. FAQ COMPLETO DE USO DO SISTEMA */}
        <section id="duvidas" className="py-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="font-heading text-xs font-bold uppercase tracking-widest text-primary mb-3">
              Tire Todas as Suas Dúvidas
            </h2>
            <p className="font-heading text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
              Perguntas Frequentes Sobre o Uso do Sistema
            </p>
            <p className="font-sans text-sm text-muted-foreground mt-3">
              Respostas diretas sobre configuração de chaves de API, WordPress, formatos suportados e assinatura.
            </p>
          </div>

          <div className="space-y-3.5">
            {DEMO_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-surface border border-border overflow-hidden shadow-xs transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    aria-expanded={isOpen}
                    className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 hover:bg-surface-muted/60 transition-colors cursor-pointer"
                  >
                    <span className="font-heading font-bold text-foreground text-sm sm:text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-primary" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-6 text-sm text-muted-foreground leading-relaxed border-t border-border pt-4">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. PLANOS & CALL TO ACTION PARA ASSINATURA */}
        <section
          id="assinar"
          className="py-20 bg-surface-muted/40 border-y border-border scroll-mt-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <Badge variant="purple" size="md" className="mb-4">
                Assinatura Imediata &amp; Sem Fidelidade
              </Badge>
              <h2 className="font-heading text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">
                Escolha Seu Plano e Comece a Automatizar Hoje
              </h2>
              <p className="font-sans text-muted-foreground text-base mt-3">
                Selecione o plano compatível com o seu volume de artigos, sites WordPress e módulos de criação multimídia ou afiliados.
              </p>
            </div>

            {plans && plans.length > 0 ? (
              <PricingCarousel plans={plans} />
            ) : (
              <div className="text-center">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 py-4 px-8 rounded-2xl font-bold text-base text-white bg-gradient-to-r from-[#2563EB] to-[#7C3AED]"
                >
                  <span>Criar Conta e Escolher Plano</span>
                  <ArrowRight className="w-5 h-5" />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* 7. CTA FINAL DE CONVERSÃO */}
        <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center relative">
          <div className="p-10 sm:p-16 rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#111F38] to-[#0A1224] text-white border border-primary/20 shadow-2xl relative overflow-hidden">
            <BrandDecoration variant="waves" />
            <BrandDecoration variant="glow" />

            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-semibold mb-6 relative z-10">
              <Check className="w-3.5 h-3.5" />
              Pronto em poucos minutos com Guia Inicial passo a passo
            </div>

            <h2 className="font-heading text-3xl sm:text-5xl font-black text-white tracking-tight mb-4 max-w-2xl mx-auto leading-tight relative z-10">
              Leve Seu Portal WordPress para o Próximo Nível
            </h2>
            <p className="font-sans text-slate-300 text-base sm:text-lg max-w-xl mx-auto mb-8 relative z-10">
              Faça sua assinatura agora ou crie sua conta gratuita para testar o fluxo completo do GeraFeed no seu próprio site.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-lg mx-auto relative z-10">
              <Link
                href="/register"
                onClick={() =>
                  trackEvent("cta_click", {
                    cta_location: "footer_cta_demonstracao",
                    page_path: "/demonstracao",
                  })
                }
                className="w-full sm:w-auto py-4 px-8 rounded-2xl font-bold text-base text-white bg-gradient-to-r from-[#2563EB] to-[#7C3AED] hover:opacity-95 transition-all duration-300 shadow-xl shadow-primary/30 flex items-center justify-center gap-2 hover:scale-[1.02]"
              >
                <span>Fazer Assinatura / Criar Conta</span>
                <ArrowRight className="w-5 h-5" />
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto py-4 px-6 rounded-2xl font-semibold text-sm text-white/90 bg-white/10 hover:bg-white/15 border border-white/15 transition-colors flex items-center justify-center"
              >
                Já tenho conta • Entrar
              </Link>
            </div>

            <p className="text-xs text-slate-400 mt-5 relative z-10 flex items-center justify-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
              Sem fidelidade • Cancelamento simples direto no painel
            </p>
          </div>
        </section>
      </main>

      <PublicFooter />
      <WhatsAppFloat pagePath="/demonstracao" />
    </div>
  );
}
