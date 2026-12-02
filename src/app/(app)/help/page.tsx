import Link from "next/link";
import {
  Globe,
  Key,
  ShieldCheck,
  CheckCircle2,
  Lock,
  HelpCircle,
  Map,
  Sparkles,
  Image as ImageIcon,
  Mic,
  FileEdit,
  Rss,
  ShoppingBag,
  ExternalLink,
  Wrench,
  ArrowRight,
  Layers,
  Mail,
} from "lucide-react";
import { siteConfig } from "@/lib/site-config";
import { InstagramIcon, WhatsAppIcon } from "@/components/icons/social-icons";

import { PageHeader } from "@/components/design-system/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { buttonVariants } from "@/components/ui/button";

export default function HelpPage() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-10">
      <PageHeader
        title="Central de Ajuda & Documentação"
        description="Tudo o que você precisa para configurar chaves de API (texto, imagens, áudio/vídeo), conectar seu WordPress, criar matérias multimídia e monetizar com afiliados."
        icon={<HelpCircle className="w-5 h-5 text-primary" />}
        actions={
          <Link
            href="/onboarding"
            className={buttonVariants({ variant: "gradient", size: "sm" })}
          >
            <Map className="w-4 h-4" />
            Abrir Guia Inicial Passo a Passo
          </Link>
        }
      />

      {/* Navegação Rápida por Âncoras */}
      <Card className="p-4 bg-surface-muted/30">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-heading font-semibold text-foreground mr-1">
            Navegação rápida:
          </span>
          {[
            { href: "#visao-geral", label: "3 Fluxos do Sistema" },
            { href: "#chaves-api", label: "Chaves de API (Texto)" },
            { href: "#ia-imagens-audio", label: "Chaves de Imagens & Áudio" },
            { href: "#criacao-manual", label: "Criar Matéria / Pauta" },
            { href: "#wordpress", label: "WordPress & WooCommerce" },
            { href: "#afiliados", label: "Módulo de Afiliados" },
            { href: "#troubleshooting", label: "Solução de Problemas" },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-2.5 py-1 rounded-lg bg-surface border border-border text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors font-medium"
            >
              {item.label}
            </a>
          ))}
        </div>
      </Card>

      {/* Banner para quem está começando */}
      <Alert variant="info" title="Primeira vez no GeraFeed?">
        Se você acabou de criar sua conta e quer um roteiro sequencial da configuração zero até o primeiro post publicado,{" "}
        <Link href="/onboarding" className="underline font-semibold text-primary">
          acesse o Guia Inicial em 7 Passos
        </Link>
        .
      </Alert>

      {/* SEÇÃO 1: VISÃO GERAL DOS 3 FLUXOS */}
      <section id="visao-geral" className="space-y-6 scroll-mt-6">
        <div className="space-y-1">
          <Badge variant="default" size="sm">
            Visão Geral da Plataforma
          </Badge>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Como Funciona o GeraFeed: Os 3 Fluxos de Publicação
          </h2>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Na aba <strong>Publicar Posts</strong> (ou diretamente pelo menu lateral), você escolhe a origem do conteúdo e publica com revisão humana obrigatória.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card className="flex flex-col justify-between">
            <CardHeader>
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20 mb-2">
                <Rss className="w-5 h-5" />
              </div>
              <CardTitle className="text-base">1. Curadoria de Notícias RSS</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Cadastre feeds RSS em <strong>Configurações → Fontes RSS</strong>. Na fila de{" "}
                <strong>Publicar Posts</strong>, o motor sincroniza os feeds, faz scraping do texto integral da matéria original, reescreve com IA, gera metadados SEO Yoast e insere atribuição legal à fonte.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Link
                href="/articles"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                Ir para Fila de Notícias <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20 mb-2">
                <FileEdit className="w-5 h-5" />
              </div>
              <CardTitle className="text-base">
                2. Criar Matéria / Pauta Multimídia
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Transforme anotações de texto, entrevistas, links do <strong>YouTube</strong>,{" "}
                <strong>Instagram Reels</strong>, arquivos <strong>MP3</strong> ou gravações de microfone em artigos estruturados com 4 níveis de complemento + fotos no corpo e capa por IA.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Link
                href="/publishing/manual"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                Abrir Criar Matéria <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between">
            <CardHeader>
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-500/20 mb-2">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <CardTitle className="text-base">
                3. Monetização &amp; Afiliados (Pro)
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Importe produtos do Mercado Livre, gerencie ofertas, gere Reviews, Comparativos e Guias de Compra completos ou injete caixas de oferta com rastreamento de cliques dentro das notícias RSS.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Link
                href="/publishing/affiliate"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                Explorar Afiliados <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </section>

      <Separator />

      {/* SEÇÃO 2: CHAVES DE API DE TEXTO */}
      <section id="chaves-api" className="space-y-6 scroll-mt-6">
        <div className="space-y-2">
          <Badge variant="purple" size="sm">
            <Sparkles className="w-3 h-3" />
            Provedores de LLM (Texto)
          </Badge>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Guia Completo: Como Gerar sua Chave de API de IA (Texto)
          </h2>
          <p className="text-sm text-muted-foreground max-w-3xl leading-relaxed">
            Para processar notícias e gerar matérias, o GeraFeed conecta-se ao provedor de IA usando sua <strong>API Key</strong> (criptografada com AES-256-GCM no banco). Cadastre e teste em{" "}
            <Link href="/settings/ai?tab=connection" className="text-primary underline font-medium">
              Configurações → Inteligência Artificial → Conexão &amp; Provedor (Texto)
            </Link>
            .
          </p>
        </div>

        <Alert variant="warning" title="Atenção sobre assinaturas de Chat vs. Chave de API">
          Assinar um aplicativo de chat para uso pessoal (como ChatGPT Plus, Claude Pro ou Gemini Advanced) <strong>não inclui saldo para uso via API</strong>. As chaves de API utilizam a plataforma de desenvolvedor de cada empresa (algumas oferecem nível gratuito, como Google AI Studio; outras cobram apenas pelos tokens consumidos).
        </Alert>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-surface-muted/60 border-b border-border">
                <th className="p-3 font-heading font-semibold">Serviço</th>
                <th className="p-3 font-heading font-semibold">Provedor no GeraFeed</th>
                <th className="p-3 font-heading font-semibold">Base URL</th>
                <th className="p-3 font-heading font-semibold">Modelo Sugerido</th>
                <th className="p-3 font-heading font-semibold">Custo Inicial</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-surface">
              <tr>
                <td className="p-3 font-semibold">Google Gemini</td>
                <td className="p-3">Google Gemini</td>
                <td className="p-3 text-muted-foreground italic">Deixe em branco</td>
                <td className="p-3 font-mono text-xs">gemini-1.5-flash</td>
                <td className="p-3">
                  <Badge variant="success" size="sm">Camada Gratuita</Badge>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold">OpenAI</td>
                <td className="p-3">OpenAI</td>
                <td className="p-3 text-muted-foreground italic">Deixe em branco (opcional)</td>
                <td className="p-3 font-mono text-xs">gpt-4o-mini</td>
                <td className="p-3">
                  <Badge variant="outline" size="sm">Pré-pago (USD)</Badge>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold">OpenRouter</td>
                <td className="p-3">OpenAI-Compatible</td>
                <td className="p-3 font-mono text-xs">https://openrouter.ai/api/v1</td>
                <td className="p-3 font-mono text-xs">openai/gpt-4o-mini</td>
                <td className="p-3">
                  <Badge variant="purple" size="sm">Modelos free e pagos</Badge>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold">DeepSeek</td>
                <td className="p-3">OpenAI-Compatible</td>
                <td className="p-3 font-mono text-xs">https://api.deepseek.com/v1</td>
                <td className="p-3 font-mono text-xs">deepseek-chat</td>
                <td className="p-3">
                  <Badge variant="outline" size="sm">Baixíssimo custo</Badge>
                </td>
              </tr>
              <tr>
                <td className="p-3 font-semibold">Anthropic Claude</td>
                <td className="p-3">Anthropic Claude</td>
                <td className="p-3 text-muted-foreground italic">Deixe em branco</td>
                <td className="p-3 font-mono text-xs">claude-3-5-haiku-20241022</td>
                <td className="p-3">
                  <Badge variant="outline" size="sm">Pré-pago (USD)</Badge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center justify-between">
                <span>Google Gemini (Google AI Studio)</span>
                <Badge variant="success" size="sm">Recomendado</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>
                  Acesse o{" "}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline inline-flex items-center gap-0.5"
                  >
                    Google AI Studio <ExternalLink className="w-3 h-3" />
                  </a>
                  .
                </li>
                <li>Clique em <strong>Create API key</strong> e associe a um projeto Google Cloud.</li>
                <li>Copie a chave gerada (começa com <code>AIza...</code>).</li>
                <li>
                  No GeraFeed, escolha <strong>Google Gemini</strong>, cole a chave e defina o modelo (ex: <code>gemini-1.5-flash</code> ou <code>gemini-2.5-flash</code>).
                </li>
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">OpenAI (ChatGPT API)</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>
                  Acesse a{" "}
                  <a
                    href="https://platform.openai.com/api-keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline inline-flex items-center gap-0.5"
                  >
                    Plataforma OpenAI <ExternalLink className="w-3 h-3" />
                  </a>
                  .
                </li>
                <li>Em <strong>Settings → Billing</strong>, adicione um saldo mínimo de créditos (ex: US$ 5).</li>
                <li>Em <strong>API keys</strong>, clique em <strong>Create new secret key</strong>, nomeie como <code>GeraFeed</code> e copie a chave (<code>sk-...</code>).</li>
                <li>No GeraFeed, selecione <strong>OpenAI</strong>, deixe Base URL vazio e use <code>gpt-4o-mini</code> ou <code>gpt-4o</code>.</li>
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">OpenRouter &amp; DeepSeek</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>
                  <strong>OpenRouter:</strong> gere sua chave em{" "}
                  <a
                    href="https://openrouter.ai/keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline inline-flex items-center gap-0.5"
                  >
                    openrouter.ai/keys <ExternalLink className="w-3 h-3" />
                  </a>
                  . Selecione <strong>OpenAI-Compatible</strong> e Base URL <code>https://openrouter.ai/api/v1</code>.
                </li>
                <li>
                  <strong>DeepSeek:</strong> gere sua chave em{" "}
                  <a
                    href="https://platform.deepseek.com/api_keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline inline-flex items-center gap-0.5"
                  >
                    platform.deepseek.com <ExternalLink className="w-3 h-3" />
                  </a>
                  . Selecione <strong>OpenAI-Compatible</strong>, Base URL <code>https://api.deepseek.com/v1</code> e modelo <code>deepseek-chat</code>.
                </li>
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Anthropic Claude</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>
                  Entre na{" "}
                  <a
                    href="https://console.anthropic.com/settings/keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline inline-flex items-center gap-0.5"
                  >
                    Claude Console <ExternalLink className="w-3 h-3" />
                  </a>
                  .
                </li>
                <li>Adicione créditos de API e crie uma chave chamada <code>GeraFeed</code> (<code>sk-ant-...</code>).</li>
                <li>
                  No GeraFeed, escolha <strong>Anthropic Claude</strong>, cole a chave e use{" "}
                  <code>claude-3-5-haiku-20241022</code> ou <code>claude-3-5-sonnet-20241022</code>.
                </li>
              </ol>
            </CardContent>
          </Card>
        </div>
      </section>

      <Separator />

      {/* SEÇÃO 3: CHAVES DE IMAGENS E ÁUDIO/VÍDEO */}
      <section id="ia-imagens-audio" className="space-y-6 scroll-mt-6">
        <div className="space-y-2">
          <Badge variant="info" size="sm">
            Multimídia &amp; Geração Visual
          </Badge>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Chaves para IA de Imagens e Transcrição de Áudio &amp; Vídeo
          </h2>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Configure nas abas <strong>IA de Imagens</strong> e <strong>Áudio &amp; Vídeo (Transcrição)</strong> em{" "}
            <Link href="/settings/ai?tab=images" className="text-primary underline font-medium">
              Configurações → Inteligência Artificial
            </Link>
            .
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card Imagens */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-primary" />
                Como Configurar a IA de Imagens
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                <strong>Pollinations.ai (Sem Chave):</strong> 100% gratuito usando o modelo <code>flux</code>. Basta selecionar <strong>Pollinations.ai</strong> e salvar.
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold text-foreground">
                  Hugging Face (FLUX.1 Schnell — Gratuito com Token):
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Acesse{" "}
                    <a
                      href="https://huggingface.co/settings/tokens"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline inline-flex items-center gap-0.5"
                    >
                      huggingface.co/settings/tokens <ExternalLink className="w-3 h-3" />
                    </a>
                    .
                  </li>
                  <li>
                    Clique em <strong>Create new token</strong> (tipo <strong>Read</strong> ou <em>Fine-grained</em> com permissão <em>Inference Providers</em>).
                  </li>
                  <li>
                    Cole o token <code>hf_...</code> na aba <strong>IA de Imagens</strong> e teste em <strong>Testar IA de Imagens</strong>.
                  </li>
                </ol>
              </div>
              <p>
                <strong>Herança automática:</strong> quem usa <strong>OpenAI</strong> (DALL-E 3),{" "}
                <strong>Google Gemini</strong> (Imagen 3) ou <strong>OpenRouter</strong> (FLUX.1/FLUX.2) pode apenas marcar{" "}
                <em>&ldquo;Reaproveitar a mesma chave da IA de Texto&rdquo;</em>.
              </p>
            </CardContent>
          </Card>

          {/* Card Áudio & Vídeo */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#7C3AED]" />
                Como Configurar Áudio (MP3) e Vídeos (YouTube / Reels)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <div className="space-y-1.5">
                <p className="font-semibold text-foreground">
                  Groq Whisper (Gratuito e Ultra-rápido para MP3 &amp; Microfone):
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Entre em{" "}
                    <a
                      href="https://console.groq.com/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline inline-flex items-center gap-0.5"
                    >
                      console.groq.com/keys <ExternalLink className="w-3 h-3" />
                    </a>
                    .
                  </li>
                  <li>Clique em <strong>Create API Key</strong>, nomeie como <code>GeraFeed</code> e copie a chave <code>gsk_...</code>.</li>
                  <li>
                    Na aba <strong>Áudio &amp; Vídeo</strong>, escolha <strong>Groq Whisper</strong> (<code>whisper-large-v3-turbo</code>) e clique em <strong>Testar Áudio &amp; Vídeo</strong>.
                  </li>
                </ol>
              </div>
              <p>
                <strong>Google Gemini Multimodal:</strong> se você já usa Gemini como IA de Texto e mantém a herança marcada, o Gemini transcreve tanto MP3 quanto vídeos do YouTube <strong>sem legenda</strong>.
              </p>
              <p>
                <strong>Supadata (Opcional — Instagram Reels / YouTube):</strong> para adicionar fallback dedicado em Reels do Instagram ou vídeos sem legenda pública, gere uma chave <code>sd_...</code> em{" "}
                <a
                  href="https://supadata.ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline inline-flex items-center gap-0.5"
                >
                  supadata.ai <ExternalLink className="w-3 h-3" />
                </a>{" "}
                e informe em <strong>Supadata API Key</strong>.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      <Separator />

      {/* SEÇÃO 4: CRIAÇÃO MANUAL MULTIMÍDIA */}
      <section id="criacao-manual" className="space-y-6 scroll-mt-6">
        <div className="space-y-2">
          <Badge variant="success" size="sm">
            Módulo Criar Matéria / Pauta
          </Badge>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Como Criar Matérias a partir de Texto, YouTube, Instagram ou Áudio MP3
          </h2>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Acesse{" "}
            <Link href="/publishing/manual" className="text-primary underline font-medium">
              Criar Matéria / Pauta
            </Link>{" "}
            no menu lateral para produzir reportagens autorais em segundos.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              title: "Formatar",
              badge: "0% Alteração",
              desc: "Mantém 100% das suas palavras exatas, organizando apenas parágrafos HTML, subtítulos e SEO.",
            },
            {
              title: "Leve",
              badge: "Ajuste Sutil",
              desc: "Preserva sua redação original com polimento gramatical e conectivos no tom do portal.",
            },
            {
              title: "Média",
              badge: "Apoio IA",
              desc: "Transforma tópicos e entrevistas em matéria fluida com introdução, subtítulos e conclusão.",
            },
            {
              title: "Grande",
              badge: "Expansão Total",
              desc: "Desenvolve pautas curtas em reportagens completas, aprofundadas e otimizadas para SEO.",
            },
            {
              title: "Resumo",
              badge: "Curto/Médio/Longo",
              desc: "Ideal para podcasts e vídeos longos: extrai os fatos centrais no tamanho escolhido.",
            },
          ].map((lvl) => (
            <Card key={lvl.title} className="p-4 space-y-2">
              <Badge variant="outline" size="sm">
                {lvl.badge}
              </Badge>
              <h3 className="font-heading font-bold text-sm text-foreground">
                {lvl.title}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {lvl.desc}
              </p>
            </Card>
          ))}
        </div>

        <Card className="p-5 bg-surface-muted/20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-muted-foreground">
            <div>
              <p className="font-semibold text-foreground mb-1">
                Abas de Entrada Multimídia
              </p>
              <p>
                Alterne entre <strong>Texto / Pauta</strong>, <strong>YouTube / Instagram Reels</strong> (com extração automática da transcrição e opção de usar a capa do vídeo) ou <strong>Áudio MP3 / Microfone</strong> (envie arquivos de até 25MB ou grave direto no navegador).
              </p>
            </div>
            <div>
              <p className="font-semibold text-foreground mb-1">
                Fotos no Corpo &amp; Capa
              </p>
              <p>
                Envie múltiplas fotos com legenda personalizada para inserir entre os parágrafos do artigo e escolha enviar uma foto de capa real ou gerar uma imagem inédita pela IA.
              </p>
            </div>
            <div>
              <p className="font-semibold text-foreground mb-1">
                Revisão Antes de Publicar
              </p>
              <p>
                Ao gerar, a matéria abre no editor visual onde você ajusta título, HTML, tags, SEO Yoast, categoria WordPress e decide entre salvar rascunho ou publicar imediatamente.
              </p>
            </div>
          </div>
        </Card>
      </section>

      <Separator />

      {/* SEÇÃO 5: GUIA ILUSTRADO DO WORDPRESS */}
      <section id="wordpress" className="space-y-8 scroll-mt-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="purple" className="flex items-center gap-1.5">
              <Globe className="w-3 h-3" />
              Integração WordPress REST API
            </Badge>
            <Badge variant="outline">Oficial &amp; Seguro</Badge>
          </div>
          <h2 className="text-3xl font-semibold tracking-tight">
            Guia Ilustrado: Como Conectar seu Site WordPress e WooCommerce
          </h2>
          <p className="text-muted-foreground text-sm mt-1 max-w-3xl">
            Siga o passo a passo abaixo para criar a <strong>Senha de Aplicação (Application Password)</strong> no WordPress e cadastrar seu site no GeraFeed para publicar artigos e mídias automaticamente com 1 clique.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-foreground">
              Recomendação Importante de Segurança
            </p>
            <p className="text-muted-foreground leading-relaxed">
              <strong>Nunca use a sua senha pessoal de login do WordPress no GeraFeed!</strong> O WordPress possui um sistema nativo de <strong>Senhas da Aplicação</strong> criado especificamente para APIs. O recomendado é criar um usuário exclusivo no WordPress apenas para a automação do GeraFeed (por exemplo: <code>api_gerafeed</code>) com a função de Administrador ou Editor.
            </p>
          </div>
        </div>

        {/* PASSO 1 WORDPRESS */}
        <Card className="border border-border shadow-xs overflow-hidden">
          <CardHeader className="bg-surface-muted/30 border-b border-border pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">
                  1
                </span>
                No WordPress: Acesse Usuários e Crie a Senha de Aplicação
              </CardTitle>
              <Badge variant="outline" size="sm">Painel do WordPress</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground">
              <li>
                Acesse o painel do seu WordPress (<code>seu-site.com.br/wp-admin</code>).
              </li>
              <li>
                No menu lateral esquerdo, vá em <strong>Usuários → Adicionar usuário</strong> (ou clique em <strong>Perfil</strong> / <strong>Todos os usuários</strong> para editar um usuário já existente).
              </li>
              <li>
                <strong>Role a tela para baixo</strong> até a seção <strong>&quot;Senhas da aplicação&quot;</strong>.
              </li>
              <li>
                No campo <strong>&quot;Novo nome de senha da aplicação&quot;</strong>, digite: <code className="text-primary font-mono bg-surface-muted px-1.5 py-0.5 rounded">GeraFeed</code>.
              </li>
              <li>
                Clique no botão azul <strong>&quot;Adicionar senha de aplicativo&quot;</strong>.
              </li>
            </ol>

            <div className="mt-4 pt-2 border-t border-border/60">
              <p className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-primary" />
                Localização do campo no painel do WordPress:
              </p>
              <div className="rounded-xl overflow-hidden border border-border bg-black/5 dark:bg-white/5 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/help/wordpress/wp-pass-1.png"
                  alt="Tela do WordPress - Seção Senhas da Aplicação e botão Adicionar Senha de Aplicativo"
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PASSO 2 WORDPRESS */}
        <Card className="border border-border shadow-xs overflow-hidden">
          <CardHeader className="bg-surface-muted/30 border-b border-border pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">
                  2
                </span>
                No WordPress: Copie a Senha Gerada
              </CardTitle>
              <Badge variant="outline" size="sm">Painel do WordPress</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Assim que você clicar em adicionar, o WordPress exibirá uma caixa verde com a mensagem:
              <br />
              <strong className="text-foreground">
                &quot;Sua nova senha para GeraFeed é: xxxx xxxx xxxx xxxx&quot;
              </strong>.
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm text-muted-foreground">
              <li>
                Clique no botão <strong>&quot;Copiar&quot;</strong> ao lado da senha gerada.
              </li>
              <li>
                <strong className="text-amber-600 dark:text-amber-400">Atenção:</strong> Guarde essa senha em um local seguro temporariamente, pois o WordPress <strong>não exibirá essa senha novamente</strong> depois que você fechar ou recarregar a página.
              </li>
            </ul>

            <div className="mt-4 pt-2 border-t border-border/60">
              <p className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-emerald-500" />
                Senha gerada com sucesso e botão Copiar:
              </p>
              <div className="rounded-xl overflow-hidden border border-border bg-black/5 dark:bg-white/5 shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/help/wordpress/wp-pass-2.png"
                  alt="Tela do WordPress - Senha de aplicação gerada com botão Copiar"
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PASSO 3 WORDPRESS */}
        <Card className="border border-border shadow-xs overflow-hidden">
          <CardHeader className="bg-surface-muted/30 border-b border-border pb-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">
                  3
                </span>
                No GeraFeed: Cadastre seu Site no Menu WordPress
              </CardTitle>
              <Badge variant="purple" size="sm">Painel do GeraFeed</Badge>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Agora volte ao painel do <strong>GeraFeed</strong> e cadastre seu site para finalizar a integração:
            </p>
            <ol className="list-decimal pl-5 space-y-2.5 text-sm text-muted-foreground">
              <li>
                No menu lateral do GeraFeed, clique em{" "}
                <Link href="/settings/wordpress" className="text-primary underline font-semibold">
                  Configurações → WordPress
                </Link>
                .
              </li>
              <li>
                Clique no botão <strong>&quot;+ Adicionar Novo Site WordPress&quot;</strong>.
              </li>
              <li>
                Preencha os campos da janela modal:
                <ul className="list-disc pl-5 mt-1.5 space-y-1 text-xs text-muted-foreground">
                  <li>
                    <strong className="text-foreground">Nome do Destino:</strong> Um nome para você reconhecer seu site (ex: <em>Portal de Notícias</em>, <em>Meu Blog</em>).
                  </li>
                  <li>
                    <strong className="text-foreground">URL Base do WordPress:</strong> A URL completa do site com HTTPS (ex: <code>https://seusite.com.br</code>).
                  </li>
                  <li>
                    <strong className="text-foreground">Usuário REST API:</strong> O <strong>mesmo nome de usuário</strong> cadastrado no WordPress no Passo 1 (ex: <code>admin</code> ou <code>api_gerafeed</code>).
                  </li>
                  <li>
                    <strong className="text-foreground">Application Password:</strong> A senha de aplicação que você gerou e copiou no Passo 2.
                  </li>
                  <li>
                    <strong className="text-foreground">Prompt Padrão do Site (Opcional):</strong> Se desejar, informe a diretriz editorial ou tom de voz específico deste portal.
                  </li>
                  <li>
                    <strong className="text-foreground">Definir como Destino Padrão:</strong> Marque para selecionar este site automaticamente nas revisões de notícias.
                  </li>
                </ul>
              </li>
              <li>
                Clique no botão <strong>&quot;Criar Destino&quot;</strong>. O GeraFeed testará a conexão na hora e sincronizará as categorias do seu WordPress!
              </li>
            </ol>

            <div className="mt-4 pt-2 border-t border-border/60">
              <p className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-primary" />
                Modal de cadastro no GeraFeed:
              </p>
              <div className="rounded-xl overflow-hidden border border-border bg-black/5 dark:bg-white/5 shadow-sm max-w-2xl mx-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/help/wordpress/wp-pass-3.png"
                  alt="Modal Adicionar Novo Site WordPress no GeraFeed"
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Chaves WooCommerce */}
        <Card className="p-6 space-y-3 bg-surface-muted/20">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#00C2A8]" />
            <h3 className="font-heading font-bold text-sm text-foreground">
              Opcional (Planos com Afiliados): Gerar Chaves do WooCommerce
            </h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Para sincronizar produtos externos de afiliados direto para a vitrine da sua loja WooCommerce:
          </p>
          <ol className="list-decimal pl-5 space-y-1 text-xs text-muted-foreground">
            <li>
              No painel do WordPress, acesse <strong>WooCommerce → Configurações → Avançado → API REST</strong>.
            </li>
            <li>
              Clique em <strong>Adicionar chave</strong>, dê a descrição <code>GeraFeed</code>, escolha seu usuário e defina Permissão como <strong>Leitura/Gravação</strong>.
            </li>
            <li>
              Copie a <strong>Chave do cliente (ck_...)</strong> e a <strong>Chave secreta do cliente (cs_...)</strong> e cole dentro dos detalhes do site em <strong>Configurações → WordPress</strong>.
            </li>
          </ol>
        </Card>

        {/* CHECKLIST E REQUISITOS TÉCNICOS */}
        <div className="p-5 rounded-xl border border-border bg-surface-muted/20 space-y-3">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            Checklist para Garantir a Conexão Perfeita
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-muted-foreground">
            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
              <p className="font-semibold text-foreground">1. SSL Ativo (HTTPS)</p>
              <p>O WordPress bloqueia o uso de senhas de aplicação em conexões HTTP inseguras. Seu site deve carregar com <code>https://</code>.</p>
            </div>
            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
              <p className="font-semibold text-foreground">2. Links Permanentes</p>
              <p>Em <strong>Configurações → Links Permanentes</strong> no WordPress, selecione &quot;Nome do post&quot;. A API REST não funciona com URLs simples (<code>?p=123</code>).</p>
            </div>
            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
              <p className="font-semibold text-foreground">3. Firewalls e Plugins</p>
              <p>Se utilizar Cloudflare, Wordfence ou iThemes Security, confirme que requisições autorizadas para a rota <code>/wp-json/wp/v2/</code> não estejam bloqueadas.</p>
            </div>
          </div>
        </div>
      </section>

      <Separator />

      {/* SEÇÃO 6: AFILIADOS */}
      <section id="afiliados" className="space-y-4 scroll-mt-6">
        <div className="space-y-1">
          <Badge variant="purple" size="sm">
            Planos com Afiliados
          </Badge>
          <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Como Monetizar com o Módulo de Afiliados
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-muted-foreground">
          <Card className="p-4 space-y-1.5">
            <span className="font-heading font-bold text-primary">1. Importar Produto</span>
            <p>
              Em <strong>Afiliados → Importar Produto</strong>, cole URLs de afiliado do Mercado Livre para extrair título, marca, foto e preço automaticamente.
            </p>
          </Card>
          <Card className="p-4 space-y-1.5">
            <span className="font-heading font-bold text-primary">2. Ofertas &amp; Links</span>
            <p>
              Gerencie vendedores e links em <strong>Ofertas</strong>. Todos os cliques passam por redirecionamento rastreado para exibir estatísticas no Analytics.
            </p>
          </Card>
          <Card className="p-4 space-y-1.5">
            <span className="font-heading font-bold text-primary">3. Artigos Comerciais</span>
            <p>
              Use <strong>Publicar Posts → Conteúdo Comercial</strong> para gerar Reviews, Comparativos entre modelos, Melhores Produtos ou Guias de Compra.
            </p>
          </Card>
          <Card className="p-4 space-y-1.5">
            <span className="font-heading font-bold text-primary">4. Injeção em Notícias</span>
            <p>
              Dentro da revisão de qualquer notícia RSS, você também pode inserir caixas de produto do seu catálogo com 1 clique no meio ou fim do post.
            </p>
          </Card>
        </div>
      </section>

      <Separator />

      {/* SEÇÃO 7: TROUBLESHOOTING */}
      <section id="troubleshooting" className="space-y-4 scroll-mt-6">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-primary" />
          <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Solução de Problemas Comuns
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <Card className="p-4 space-y-1.5">
            <h3 className="font-heading font-bold text-sm text-foreground">
              Erro 429 / Insufficient Quota na OpenAI
            </h3>
            <p className="text-muted-foreground leading-relaxed">
              Significa que sua conta OpenAI da plataforma de API está sem créditos pré-pagos. Acesse{" "}
              <code>platform.openai.com → Settings → Billing</code> e adicione saldo, ou utilize o{" "}
              <strong>Google Gemini</strong> no Google AI Studio que possui cota gratuita inicial.
            </p>
          </Card>

          <Card className="p-4 space-y-1.5">
            <h3 className="font-heading font-bold text-sm text-foreground">
              WordPress retorna erro 401 ou 403 ao conectar
            </h3>
            <p className="text-muted-foreground leading-relaxed">
              Confirme se a URL começa com <code>https://</code>, se você digitou o <strong>Nome de Usuário</strong> correto (não o e-mail) e se gerou uma <strong>Application Password</strong> (não a senha de login). Verifique também se plugins de segurança (Wordfence/Cloudflare) não bloqueiam <code>/wp-json/wp/v2/</code>.
            </p>
          </Card>

          <Card className="p-4 space-y-1.5">
            <h3 className="font-heading font-bold text-sm text-foreground">
              Falha ao gerar imagem no Hugging Face
            </h3>
            <p className="text-muted-foreground leading-relaxed">
              Ao gerar um token <em>Fine-grained</em> no Hugging Face, garanta que a permissão{" "}
              <strong>&ldquo;Make calls to Inference Providers&rdquo;</strong> esteja marcada. Se preferir evitar tokens, selecione <strong>Pollinations.ai</strong> que gera imagens gratuitamente sem chave.
            </p>
          </Card>

          <Card className="p-4 space-y-1.5">
            <h3 className="font-heading font-bold text-sm text-foreground">
              Vídeo do YouTube ou Instagram Reels não extraiu fala
            </h3>
            <p className="text-muted-foreground leading-relaxed">
              Alguns vídeos não têm legenda nativa disponível. Para YouTube sem legenda, configure o{" "}
              <strong>Google Gemini Multimodal</strong> na aba <strong>Áudio &amp; Vídeo</strong> (ele escuta o vídeo diretamente). Para Instagram Reels restritos, adicione uma chave opcional da <strong>Supadata</strong>.
            </p>
          </Card>
        </div>

        <Card className="p-5 bg-surface-muted/30 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Layers className="w-5 h-5 text-primary shrink-0" />
            <p className="text-xs text-muted-foreground">
              Pronto para revisar sua configuração passo a passo? Confira o checklist completo no Guia Inicial.
            </p>
          </div>
          <Link
            href="/onboarding"
            className={buttonVariants({ variant: "default", size: "sm", className: "shrink-0" })}
          >
            Ir para o Guia Inicial
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Card>

        <Card className="p-5 border-primary/20 bg-surface space-y-4">
          <div className="space-y-1">
            <h3 className="font-heading font-bold text-base text-foreground">
              Precisa de ajuda? Fale com a gente
            </h3>
            <p className="text-xs text-muted-foreground">
              Se ficar com alguma dúvida sobre configuração, planos ou integração com WordPress, fale diretamente pelos nossos canais oficiais:
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={siteConfig.contact.whatsapp.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-semibold transition-colors"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>
                WhatsApp {siteConfig.contact.whatsapp.display} • {siteConfig.contact.whatsapp.handle}
              </span>
            </a>
            <a
              href={`mailto:${siteConfig.contact.email}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Mail className="w-4 h-4 text-primary" />
              <span>{siteConfig.contact.email}</span>
            </a>
            <a
              href={siteConfig.social.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <InstagramIcon className="w-4 h-4 text-pink-500" />
              <span>{siteConfig.social.instagram.handle}</span>
            </a>
          </div>
        </Card>
      </section>
    </div>
  );
}
