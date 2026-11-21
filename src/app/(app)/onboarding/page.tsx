import Link from "next/link";
import {
  Map,
  Key,
  Image as ImageIcon,
  Mic,
  Sliders,
  Globe,
  Rss,
  Send,
  FileEdit,
  ShoppingBag,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  BookOpen,
  AlertTriangle,
} from "lucide-react";

import { PageHeader } from "@/components/design-system/page-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

export default function OnboardingPage() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-8">
      <PageHeader
        title="Guia Inicial — Passo a Passo de Configuração"
        description="Siga este roteiro completo na ordem abaixo para gerar suas chaves de API, conectar seu WordPress e publicar suas primeiras matérias em poucos minutos."
        icon={<Map className="w-5 h-5 text-emerald-500" />}
        badge={<Badge variant="success">Roteiro em 7 Passos</Badge>}
        actions={
          <Link
            href="/help"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <BookOpen className="w-4 h-4" />
            Abrir Central de Ajuda
          </Link>
        }
      />

      <Alert variant="info" title="Antes de começar — Segurança & Opções Gratuitas">
        Todas as suas chaves de API e senhas do WordPress são armazenadas no banco com{" "}
        <strong>criptografia autenticada AES-256-GCM</strong>. Você pode começar{" "}
        <strong>100% sem custo adicional de IA</strong> usando Google Gemini (camada gratuita),
        Pollinations.ai (imagens sem chave), Hugging Face (FLUX gratuito) e Groq Whisper (áudio gratuito).
      </Alert>

      {/* Índice rápido das etapas */}
      <Card className="p-4 bg-surface-muted/30">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-heading font-semibold text-foreground mr-1">
            Ir para etapa:
          </span>
          {[
            { href: "#passo-1", label: "1. Chave de IA (Texto)" },
            { href: "#passo-2", label: "2. IA de Imagens" },
            { href: "#passo-3", label: "3. Áudio & Vídeo" },
            { href: "#passo-4", label: "4. Nicho & Tom Editorial" },
            { href: "#passo-5", label: "5. WordPress & WooCommerce" },
            { href: "#passo-6", label: "6. Fontes RSS" },
            { href: "#passo-7", label: "7. Publicar Conteúdo" },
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

      <div className="space-y-6">
        {/* PASSO 1: IA DE TEXTO */}
        <Card id="passo-1" className="overflow-hidden scroll-mt-6">
          <CardHeader className="bg-surface-muted/30 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-heading font-bold text-sm shrink-0">
                1
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-lg">
                    Gerar e Configurar a Chave de API da IA (Texto)
                  </CardTitle>
                  <Badge variant="danger" size="sm">
                    Obrigatório
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  A IA de Texto é o motor que lê fontes RSS, pautas manuais ou transcrições e escreve a matéria completa em HTML com SEO.
                </CardDescription>
              </div>
            </div>
            <Link
              href="/settings/ai?tab=connection"
              className={buttonVariants({
                variant: "gradient",
                size: "sm",
                className: "shrink-0",
              })}
            >
              <Key className="w-3.5 h-3.5" />
              Configurar IA de Texto
            </Link>
          </CardHeader>

          <CardContent className="pt-6 space-y-5 text-sm">
            <p className="text-muted-foreground leading-relaxed">
              Escolha <strong>um</strong> dos provedores abaixo, gere sua{" "}
              <strong>API Key</strong> no painel oficial do provedor e cadastre em{" "}
              <strong>Configurações → Inteligência Artificial → Conexão &amp; Provedor (Texto)</strong>.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Google Gemini */}
              <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-heading font-bold text-foreground flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-primary" />
                    Google Gemini
                  </h4>
                  <Badge variant="success" size="sm">
                    Tem Camada Gratuita
                  </Badge>
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-muted-foreground">
                  <li>
                    Acesse o{" "}
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium underline inline-flex items-center gap-0.5"
                    >
                      Google AI Studio <ExternalLink className="w-3 h-3" />
                    </a>{" "}
                    com sua conta Google.
                  </li>
                  <li>
                    Clique em <strong>Create API key</strong>, selecione ou crie um projeto e copie a chave gerada (começa com <code>AIza...</code>).
                  </li>
                  <li>
                    No GeraFeed: selecione Provedor <strong>Google Gemini</strong>, deixe <strong>Base URL</strong> vazio e use o modelo{" "}
                    <code>gemini-1.5-flash</code> (ou <code>gemini-2.5-flash</code>).
                  </li>
                </ol>
              </div>

              {/* OpenAI */}
              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-heading font-bold text-foreground">
                    OpenAI (GPT-4o / GPT-4o-mini)
                  </h4>
                  <Badge variant="outline" size="sm">
                    Créditos Pré-pagos
                  </Badge>
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-muted-foreground">
                  <li>
                    Acesse{" "}
                    <a
                      href="https://platform.openai.com/api-keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium underline inline-flex items-center gap-0.5"
                    >
                      OpenAI API Keys <ExternalLink className="w-3 h-3" />
                    </a>{" "}
                    e confirme que há saldo em <strong>Settings → Billing</strong> (assinar ChatGPT Plus não dá créditos de API).
                  </li>
                  <li>
                    Clique em <strong>Create new secret key</strong>, dê o nome <code>GeraFeed</code> e copie a chave (<code>sk-...</code>).
                  </li>
                  <li>
                    No GeraFeed: selecione <strong>OpenAI</strong>, deixe <strong>Base URL</strong> vazio e informe <code>gpt-4o-mini</code> (custo baixo) ou <code>gpt-4o</code>.
                  </li>
                </ol>
              </div>

              {/* OpenRouter */}
              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-heading font-bold text-foreground">
                    OpenRouter (Vários Modelos em 1 Chave)
                  </h4>
                  <Badge variant="purple" size="sm">
                    Multimodelo
                  </Badge>
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-muted-foreground">
                  <li>
                    Entre em{" "}
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium underline inline-flex items-center gap-0.5"
                    >
                      openrouter.ai/keys <ExternalLink className="w-3 h-3" />
                    </a>{" "}
                    e clique em <strong>Create Key</strong> (começa com <code>sk-or-v1-...</code>).
                  </li>
                  <li>
                    No GeraFeed: escolha <strong>OpenAI-Compatible</strong>.
                  </li>
                  <li>
                    Preencha <strong>Base URL</strong>: <code>https://openrouter.ai/api/v1</code> e o modelo desejado (ex: <code>openai/gpt-4o-mini</code>, <code>google/gemini-2.5-flash</code> ou <code>deepseek/deepseek-chat</code>).
                  </li>
                </ol>
              </div>

              {/* DeepSeek e Anthropic */}
              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-heading font-bold text-foreground">
                    DeepSeek ou Anthropic Claude
                  </h4>
                  <Badge variant="secondary" size="sm">
                    Avançado
                  </Badge>
                </div>
                <ul className="list-disc pl-4 space-y-1.5 text-xs text-muted-foreground">
                  <li>
                    <strong>DeepSeek:</strong> gere sua chave em{" "}
                    <a
                      href="https://platform.deepseek.com/api_keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium underline inline-flex items-center gap-0.5"
                    >
                      platform.deepseek.com <ExternalLink className="w-3 h-3" />
                    </a>
                    . Use Provedor <strong>OpenAI-Compatible</strong>, Base URL{" "}
                    <code>https://api.deepseek.com/v1</code> e Modelo <code>deepseek-chat</code>.
                  </li>
                  <li>
                    <strong>Anthropic Claude:</strong> gere sua chave em{" "}
                    <a
                      href="https://console.anthropic.com/settings/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary font-medium underline inline-flex items-center gap-0.5"
                    >
                      Claude Console <ExternalLink className="w-3 h-3" />
                    </a>
                    . Selecione <strong>Anthropic Claude</strong> e Modelo{" "}
                    <code>claude-3-5-haiku-20241022</code> ou <code>claude-3-5-sonnet-20241022</code>.
                  </li>
                </ul>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Validação obrigatória:</strong> após colar a chave no GeraFeed, clique em{" "}
                <strong>Salvar Configurações de Conexão</strong> e depois no botão{" "}
                <strong>Testar Conexão</strong> no topo da aba para garantir que o modelo respondeu corretamente.
              </span>
            </div>
          </CardContent>
        </Card>

        {/* PASSO 2: IA DE IMAGENS */}
        <Card id="passo-2" className="overflow-hidden scroll-mt-6">
          <CardHeader className="bg-surface-muted/30 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-heading font-bold text-sm shrink-0">
                2
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-lg">
                    Configurar a IA de Imagens e Estratégia de Capa
                  </CardTitle>
                  <Badge variant="info" size="sm">
                    Recomendado
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  Defina como o GeraFeed obtém ou gera as imagens destacadas dos seus artigos sem infringir direitos autorais.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/settings/ai?tab=images"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Credenciais de Imagem
              </Link>
              <Link
                href="/settings/images"
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                Prompt &amp; Estilos
              </Link>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-5 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                <Badge variant="success" size="sm">
                  Opção A • Sem Chave
                </Badge>
                <h4 className="font-heading font-bold text-foreground">
                  Pollinations.ai (FLUX)
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  100% gratuito e sem cadastro. Na aba{" "}
                  <strong>IA de Imagens</strong>, desmarque a herança, escolha{" "}
                  <strong>Pollinations.ai</strong>, salve e clique em{" "}
                  <strong>Testar IA de Imagens</strong>.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-2">
                <Badge variant="default" size="sm">
                  Opção B • Token Gratuito
                </Badge>
                <h4 className="font-heading font-bold text-foreground">
                  Hugging Face (FLUX.1 Schnell)
                </h4>
                <ol className="list-decimal pl-4 space-y-1 text-xs text-muted-foreground">
                  <li>
                    Acesse{" "}
                    <a
                      href="https://huggingface.co/settings/tokens"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline inline-flex items-center gap-0.5"
                    >
                      Hugging Face Tokens <ExternalLink className="w-3 h-3" />
                    </a>
                    .
                  </li>
                  <li>
                    Clique em <strong>Create new token</strong>, escolha tipo{" "}
                    <strong>Read</strong> (ou <em>Fine-grained</em> com permissão{" "}
                    <em>Make calls to Inference Providers</em>).
                  </li>
                  <li>
                    Copie o token <code>hf_...</code> e salve com o modelo padrão{" "}
                    <code>black-forest-labs/FLUX.1-schnell</code>.
                  </li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2">
                <Badge variant="purple" size="sm">
                  Opção C • Chave Herdada
                </Badge>
                <h4 className="font-heading font-bold text-foreground">
                  DALL-E 3 / Imagen 3 / OpenRouter
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Se sua IA de Texto é <strong>OpenAI</strong>,{" "}
                  <strong>Google Gemini</strong> ou <strong>OpenRouter</strong>, basta marcar{" "}
                  <em>&ldquo;Reaproveitar a mesma chave da IA de Texto&rdquo;</em>. Se usa Anthropic Claude, escolha Pollinations, Hugging Face ou insira uma chave dedicada.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2">
              <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-foreground">
                3 Estratégias de Imagem Disponíveis
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-muted-foreground">
                <div>
                  <strong className="text-foreground">1. Gerar com IA:</strong> cria uma arte exclusiva contextualizada no estilo escolhido (Realista, Cartoon 3D, Ilustração, Sátira/Charge ou Personalizado).
                </div>
                <div>
                  <strong className="text-foreground">2. Processar com Sharp:</strong> aplica inversão horizontal, ajuste leve e conversão otimizada localmente (sem custo de API).
                </div>
                <div>
                  <strong className="text-foreground">3. Original do RSS:</strong> utiliza a foto original da matéria com atribuição formal à fonte.
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PASSO 3: ÁUDIO & VÍDEO */}
        <Card id="passo-3" className="overflow-hidden scroll-mt-6">
          <CardHeader className="bg-surface-muted/30 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-heading font-bold text-sm shrink-0">
                3
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-lg">
                    Configurar Transcrição de Áudio (MP3) e Vídeos (YouTube / Reels)
                  </CardTitle>
                  <Badge variant="purple" size="sm">
                    Criação Manual Multimídia
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  Necessário caso queira transformar áudios MP3, gravações de microfone ou vídeos do YouTube e Instagram Reels em matérias prontas.
                </CardDescription>
              </div>
            </div>
            <Link
              href="/settings/ai?tab=audio"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "shrink-0",
              })}
            >
              <Mic className="w-3.5 h-3.5" />
              Configurar Áudio &amp; Vídeo
            </Link>
          </CardHeader>

          <CardContent className="pt-6 space-y-4 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-2">
                <Badge variant="success" size="sm">
                  Gratuito &amp; Ultra-Rápido
                </Badge>
                <h4 className="font-heading font-bold text-foreground">
                  Groq Whisper (MP3 &amp; Microfone)
                </h4>
                <ol className="list-decimal pl-4 space-y-1 text-xs text-muted-foreground">
                  <li>
                    Acesse{" "}
                    <a
                      href="https://console.groq.com/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline inline-flex items-center gap-0.5"
                    >
                      console.groq.com/keys <ExternalLink className="w-3 h-3" />
                    </a>{" "}
                    e faça login gratuito.
                  </li>
                  <li>
                    Clique em <strong>Create API Key</strong>, nomeie como <code>GeraFeed</code> e copie a chave <code>gsk_...</code>.
                  </li>
                  <li>
                    Na aba <strong>Áudio &amp; Vídeo</strong>, selecione <strong>Groq Whisper</strong> (<code>whisper-large-v3-turbo</code>), cole a chave e salve.
                  </li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-2">
                <Badge variant="default" size="sm">
                  Multimodal (YouTube + MP3)
                </Badge>
                <h4 className="font-heading font-bold text-foreground">
                  Google Gemini Multimodal
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Se sua IA de Texto já é o <strong>Google Gemini</strong>, basta deixar marcada a opção{" "}
                  <em>&ldquo;Reaproveitar a mesma chave da IA de Texto&rdquo;</em>. Além de transcrever MP3, o Gemini consegue analisar vídeos do YouTube mesmo quando eles <strong>não possuem legenda automática</strong>!
                </p>
              </div>

              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2">
                <Badge variant="outline" size="sm">
                  Opcional • Instagram Reels
                </Badge>
                <h4 className="font-heading font-bold text-foreground">
                  Supadata API Key
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  O YouTube já extrai legendas nativas gratuitamente sem chave. Caso publique muito a partir de{" "}
                  <strong>Instagram Reels</strong> ou vídeos restritos, gere uma chave gratuita/paga em{" "}
                  <a
                    href="https://supadata.ai"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline inline-flex items-center gap-0.5"
                  >
                    supadata.ai <ExternalLink className="w-3 h-3" />
                  </a>{" "}
                  (<code>sd_...</code>) e cole no campo opcional <strong>Supadata API Key</strong>.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PASSO 4: PROMPT EDITORIAL */}
        <Card id="passo-4" className="overflow-hidden scroll-mt-6">
          <CardHeader className="bg-surface-muted/30 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-heading font-bold text-sm shrink-0">
                4
              </div>
              <div>
                <CardTitle className="text-lg">
                  Definir Nicho do Portal e Estilos de Escrita
                </CardTitle>
                <CardDescription className="mt-1">
                  Personalize o tom editorial da IA para que todas as matérias tenham a identidade exata do seu veículo.
                </CardDescription>
              </div>
            </div>
            <Link
              href="/settings/ai?tab=prompt"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "shrink-0",
              })}
            >
              <Sliders className="w-3.5 h-3.5" />
              Configurar Prompt Editorial
            </Link>
          </CardHeader>

          <CardContent className="pt-6 text-xs text-muted-foreground space-y-2">
            <p>
              Na aba <strong>Prompt Editorial &amp; Nichos</strong>, selecione a{" "}
              <strong className="text-foreground">Área de Atuação do Portal</strong> (Tecnologia, Negócios, Política, Saúde, Entretenimento, Esportes ou Personalizado) e escolha até{" "}
              <strong className="text-foreground">3 Estilos de Escrita</strong> combinados (ex: <em>Informativo + Atraente + Analítico</em>).
            </p>
          </CardContent>
        </Card>

        {/* PASSO 5: WORDPRESS */}
        <Card id="passo-5" className="overflow-hidden scroll-mt-6">
          <CardHeader className="bg-surface-muted/30 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-heading font-bold text-sm shrink-0">
                5
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-lg">
                    Gerar Senha de Aplicação e Conectar seu WordPress
                  </CardTitle>
                  <Badge variant="danger" size="sm">
                    Obrigatório
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  Integração oficial via WordPress REST API e Application Passwords — sem precisar instalar nenhum plugin no seu site.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/help#wordpress"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                Ver Prints do Passo a Passo
              </Link>
              <Link
                href="/settings/wordpress"
                className={buttonVariants({ variant: "gradient", size: "sm" })}
              >
                <Globe className="w-3.5 h-3.5" />
                Conectar WordPress
              </Link>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-4 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2">
                <h4 className="font-heading font-bold text-foreground text-xs uppercase tracking-wider">
                  A. No Painel do seu WordPress (wp-admin)
                </h4>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-muted-foreground">
                  <li>
                    Acesse <code>seusite.com.br/wp-admin</code> e entre em{" "}
                    <strong>Usuários → Adicionar usuário</strong> (recomendado criar <code>api_gerafeed</code> como Administrador ou Editor) ou edite seu Perfil.
                  </li>
                  <li>
                    Role até a seção <strong>Senhas da aplicação</strong>.
                  </li>
                  <li>
                    Digite <code>GeraFeed</code> no campo de nome e clique em{" "}
                    <strong>Adicionar senha de aplicativo</strong>.
                  </li>
                  <li>
                    <strong>Copie a senha exibida</strong> (formato <code>xxxx xxxx xxxx xxxx</code>), pois ela não será mostrada novamente.
                  </li>
                </ol>
              </div>

              <div className="p-4 rounded-xl border border-border bg-surface-muted/20 space-y-2">
                <h4 className="font-heading font-bold text-foreground text-xs uppercase tracking-wider">
                  B. No Painel do GeraFeed
                </h4>
                <ol className="list-decimal pl-4 space-y-1.5 text-xs text-muted-foreground">
                  <li>
                    Acesse <strong>Configurações → WordPress</strong> e clique em{" "}
                    <strong>+ Adicionar Novo Site WordPress</strong>.
                  </li>
                  <li>
                    Informe <strong>Nome do Destino</strong>, <strong>URL Base com HTTPS</strong> (<code>https://seusite.com.br</code>), <strong>Usuário REST API</strong> e a <strong>Application Password</strong>.
                  </li>
                  <li>
                    Clique em <strong>Criar Destino</strong>: o GeraFeed valida a conexão na hora e sincroniza todas as categorias do seu site!
                  </li>
                  <li>
                    <em>(Opcional — WooCommerce):</em> em planos com Afiliados, gere <code>ck_...</code> e <code>cs_...</code> em{" "}
                    <strong>WooCommerce → Configurações → Avançado → API REST</strong> para publicar produtos na loja.
                  </li>
                </ol>
              </div>
            </div>

            <div className="p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Requisitos do WordPress:</strong> o site precisa usar <strong>HTTPS ativo</strong> e ter{" "}
                <strong>Links Permanentes</strong> configurados como <em>&ldquo;Nome do post&rdquo;</em> (em Configurações → Links Permanentes no WordPress).
              </span>
            </div>
          </CardContent>
        </Card>

        {/* PASSO 6: FONTES RSS */}
        <Card id="passo-6" className="overflow-hidden scroll-mt-6">
          <CardHeader className="bg-surface-muted/30 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-heading font-bold text-sm shrink-0">
                6
              </div>
              <div>
                <CardTitle className="text-lg">
                  Cadastrar Fontes RSS e Associar aos Portais
                </CardTitle>
                <CardDescription className="mt-1">
                  Cadastre os feeds de notícias do seu nicho para alimentar sua fila automática de curadoria.
                </CardDescription>
              </div>
            </div>
            <Link
              href="/settings/sources"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "shrink-0",
              })}
            >
              <Rss className="w-3.5 h-3.5" />
              Configurar Fontes RSS
            </Link>
          </CardHeader>

          <CardContent className="pt-6 text-xs text-muted-foreground space-y-2">
            <ol className="list-decimal pl-4 space-y-1.5">
              <li>
                Vá em <strong>Configurações → Fontes RSS</strong> e adicione o <strong>Nome da Fonte</strong>, o{" "}
                <strong>Nome para Crédito Legal</strong> (que aparecerá na atribuição da matéria) e a <strong>URL do Feed RSS</strong> (ex: <code>https://portal.com.br/feed</code>).
              </li>
              <li>
                Dentro de <strong>Configurações → WordPress</strong>, você pode vincular quais feeds alimentam cada site WordPress e até definir um prompt específico por site ou por feed.
              </li>
            </ol>
          </CardContent>
        </Card>

        {/* PASSO 7: PUBLICAR CONTEÚDO */}
        <Card id="passo-7" className="border-2 border-primary/40 shadow-md shadow-primary/5 overflow-hidden scroll-mt-6">
          <CardHeader className="bg-gradient-to-r from-[#2563EB]/10 via-[#7C3AED]/10 to-[#00C2A8]/10 border-b border-border">
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white flex items-center justify-center font-heading font-bold text-sm shrink-0">
                7
              </div>
              <div>
                <CardTitle className="text-lg">
                  Tudo Configurado! Escolha seu Fluxo de Publicação
                </CardTitle>
                <CardDescription className="mt-1">
                  O GeraFeed oferece 3 modos completos para produzir e publicar artigos no seu WordPress.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl border border-border bg-surface flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <Badge variant="warning" size="sm">
                    Fluxo 1 • RSS
                  </Badge>
                  <h4 className="font-heading font-bold text-foreground">
                    Curadoria de Notícias RSS
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Sincronize seus feeds, faça scraping do conteúdo completo, reescreva com IA, revise e publique com crédito legal em 1 clique.
                  </p>
                </div>
                <Link
                  href="/articles"
                  className={buttonVariants({
                    variant: "default",
                    size: "sm",
                    className: "w-full",
                  })}
                >
                  <Send className="w-3.5 h-3.5" />
                  Abrir Fila de Notícias
                </Link>
              </div>

              <div className="p-4 rounded-xl border border-border bg-surface flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <Badge variant="success" size="sm">
                    Fluxo 2 • Multimídia
                  </Badge>
                  <h4 className="font-heading font-bold text-foreground">
                    Criar Matéria / Pauta
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Cole texto/entrevista, link do YouTube ou Instagram Reels, ou grave/envie MP3. Escolha entre Formatar, Leve, Média, Grande ou Resumo.
                  </p>
                </div>
                <Link
                  href="/publishing/manual"
                  className={buttonVariants({
                    variant: "gradient",
                    size: "sm",
                    className: "w-full",
                  })}
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  Criar Matéria Agora
                </Link>
              </div>

              <div className="p-4 rounded-xl border border-border bg-surface flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <Badge variant="purple" size="sm">
                    Fluxo 3 • Monetização
                  </Badge>
                  <h4 className="font-heading font-bold text-foreground">
                    Afiliados &amp; Produtos
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Importe produtos do Mercado Livre, gerencie ofertas e gere Reviews, Comparativos ou Guias de Compra com rastreio de cliques.
                  </p>
                </div>
                <Link
                  href="/publishing"
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                    className: "w-full",
                  })}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Central de Publicação
                </Link>
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-border bg-surface-muted/20 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
              Precisa de ajuda detalhada ou teve algum erro na integração?
            </span>
            <Link
              href="/help"
              className="text-primary font-semibold hover:underline inline-flex items-center gap-1"
            >
              Consultar Central de Ajuda e Solução de Problemas
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
