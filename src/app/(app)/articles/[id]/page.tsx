"use client";

import { useState, useEffect, useRef, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Sparkles,
  Save,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Search,
  Globe,
  Tag,
  Image as ImageIcon,
  Upload,
  Plus,
  Calendar,
  Clock,
  RefreshCw,
} from "lucide-react";

import {
  AffiliateArticleEditor,
  ArticleProductItem,
} from "@/components/affiliate/affiliate-article-editor";
import { AffiliateBlockManager } from "@/components/affiliate/affiliate-block-manager";
import { ScheduleArticleModal } from "@/components/publishing/schedule-article-modal";
import { CanonicalDocument } from "@/lib/affiliate/canonical-document";
import { compressImageFileForUpload } from "@/lib/client-image-compress";
import { documentToEditorHtml, editorHtmlToDocument } from "@/lib/affiliate/editor-document";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/design-system/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { trackEvent } from "@/lib/analytics";
import { CompletionLevel } from "@/lib/ai/manual-prompts";
import { ImageStyle } from "@/lib/images/types";

interface Category {
  id: string;
  name: string;
  slug: string;
  wordpressId: number;
  wordpressSiteId?: string;
}

interface WordPressSite {
  id: string;
  name: string;
  isDefault: boolean;
}

interface ArticleDetail {
  id: string;
  originalTitle: string;
  originalDescription: string | null;
  originalUrl: string;
  originalPublishedAt: string | null;
  title: string | null;
  summary: string | null;
  content: string | null;
  commercialType?: string | null;
  canonicalContent?: CanonicalDocument | null;
  suggestedCategoryId: string | null;
  categoryId: string | null;
  tags: string[];
  seoFocusKeyword: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  aiScore: number | null;
  status: "PENDING" | "SCHEDULED" | "PUBLISHED" | "REJECTED";
  needsRepublish?: boolean;
  lastPublishedAt?: string | null;
  scheduledAt?: string | null;
  scheduledTimezone?: string | null;
  scheduleLastError?: string | null;
  publishOrigin?: "MANUAL" | "SCHEDULED" | "AUTO_POST";
  wordpressPostId: number | null;
  wordpressPostUrl?: string | null;
  wordpressSiteId?: string | null;
  canSchedule?: boolean;
  originalImageUrl?: string | null;
  modifiedImageUrl?: string | null;
  generatedImageUrl?: string | null;
  imagePrompt?: string | null;
  selectedImage?: string | null;
  source?: { id: string; name: string; rssUrl?: string } | null;
  suggestedCategory: Category | null;
  category: Category | null;
  articleProducts?: ArticleProductItem[];
}

export default function ReviewArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sites, setSites] = useState<WordPressSite[]>([]);

  // Editable Form Fields
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const [wordpressSiteId, setWordpressSiteId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [tagsInput, setTagsInput] = useState("");
  const [seoFocusKeyword, setSeoFocusKeyword] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [selectedImage, setSelectedImage] = useState<"ORIGINAL" | "MODIFIED" | "AI_GENERATED">("ORIGINAL");

  // Loading & Action states
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessingAi, setIsProcessingAi] = useState(false);
  const [completionLevel, setCompletionLevel] = useState<"" | CompletionLevel>("");
  const [aiImageStyle, setAiImageStyle] = useState<ImageStyle>("REALISTIC");
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isUploadingBodyImage, setIsUploadingBodyImage] = useState(false);
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const bodyFileInputRef = useRef<HTMLInputElement>(null);
  const [showPromptModal, setShowPromptModal] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [isCancelingSchedule, setIsCancelingSchedule] = useState(false);
  const [wpPostNotFound, setWpPostNotFound] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [relevanceWarning, setRelevanceWarning] = useState<{
    message: string;
    score: number;
    aiResult?: unknown;
  } | null>(null);

  useEffect(() => {
    let active = true;

    async function loadArticleAndCategories() {
      try {
        const [articleRes, categoriesRes, sitesRes, imgConfigRes] = await Promise.all([
          fetch(`/api/articles/${id}`),
          fetch("/api/wordpress/categories"),
          fetch("/api/wordpress/sites"),
          fetch("/api/images/config"),
        ]);

        if (!active) return;

        if (articleRes.ok) {
          const artData: ArticleDetail = await articleRes.json();
          setArticle(artData);
          setTitle(artData.title || artData.originalTitle || "");
          setSummary(artData.summary || "");
          if (artData.content && artData.content.includes("gerafeed-block:")) {
            setContent(artData.content);
          } else if (artData.canonicalContent && Array.isArray(artData.canonicalContent.blocks)) {
            setContent(documentToEditorHtml(artData.canonicalContent));
          } else {
            setContent(artData.content || "");
          }
          setWordpressSiteId(artData.wordpressSiteId || "");
          setCategoryId(artData.categoryId || artData.suggestedCategoryId || "");
          setTagsInput((artData.tags || []).join(", "));
          setSeoFocusKeyword(artData.seoFocusKeyword || "");
          setSeoTitle(artData.seoTitle || "");
          setSeoDescription(artData.seoDescription || "");
          setSelectedImage((artData.selectedImage as "ORIGINAL" | "MODIFIED" | "AI_GENERATED") || "ORIGINAL");
        } else {
          setErrorMessage("Erro ao carregar os dados da notícia.");
        }

        if (categoriesRes.ok) {
          const cats: Category[] = await categoriesRes.json();
          setCategories(cats);
        }

        if (sitesRes.ok) {
          const sitesData = await sitesRes.json();
          const loadedSites = sitesData.sites || [];
          setSites(loadedSites);
          
          // If no site is set yet on the article, try to set the default site
          setWordpressSiteId(prev => {
            if (!prev) {
              const defaultSite = loadedSites.find((s: WordPressSite) => s.isDefault);
              return defaultSite ? defaultSite.id : (loadedSites[0]?.id || "");
            }
            return prev;
          });
        }

        if (imgConfigRes.ok) {
          const imgConfigData = await imgConfigRes.json();
          const validStyles: ImageStyle[] = [
            "REALISTIC",
            "CARTOON",
            "DRAWING",
            "SATIRICAL_CARTOON",
            "CUSTOM",
          ];
          if (imgConfigData?.imageStyle && validStyles.includes(imgConfigData.imageStyle)) {
            setAiImageStyle(imgConfigData.imageStyle);
          }
        }
      } catch (err) {
        console.error("Error loading review page:", err);
        setErrorMessage("Erro ao conectar à API.");
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadArticleAndCategories();

    return () => {
      active = false;
    };
  }, [id]);

  // Action: Save Draft
  const handleSaveDraft = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const tagsArray = tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const hasBlocks = content.includes("gerafeed-block:");
    let canonicalPayload: unknown = undefined;
    if (hasBlocks) {
      try {
        canonicalPayload = editorHtmlToDocument(content);
      } catch (err) {
        console.warn("Falha ao gerar canonicalContent do HTML editado:", err);
      }
    }

    try {
      const res = await fetch(`/api/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary,
          content,
          canonicalContent: canonicalPayload,
          wordpressSiteId: wordpressSiteId || null,
          categoryId: categoryId || null,
          tags: tagsArray,
          seoFocusKeyword,
          seoTitle,
          seoDescription,
          selectedImage,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar rascunho.");

      setArticle((prev) => (prev ? { ...prev, ...data } : null));
      setSuccessMessage("Rascunho salvo com sucesso!");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setIsSaving(false);
    }
  };

  // Action: Process with AI
  const handleProcessAi = async (force = false) => {
    setIsProcessingAi(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!force) {
      setRelevanceWarning(null);
    }

    try {
      const payload: {
        force?: boolean;
        aiResult?: unknown;
        completionLevel?: CompletionLevel;
      } = {};
      if (completionLevel) {
        payload.completionLevel = completionLevel;
      }
      if (force) {
        payload.force = true;
        if (relevanceWarning?.aiResult) {
          payload.aiResult = relevanceWarning.aiResult;
        }
      }

      const res = await fetch(`/api/articles/${id}/process-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.notRelevant || data.message) {
          setRelevanceWarning({
            message: data.message || `Notícia considerada irrelevante para a área de atuação do portal. Os campos foram preservados.`,
            score: data.score,
            aiResult: data.aiResult,
          });
          return;
        }
        throw new Error(data.error || "Erro no processamento da IA.");
      }

      setRelevanceWarning(null);

      // API returns { success, article, aiResult }
      const updated = data.article;
      if (updated) {
        setTitle(updated.title || "");
        setSummary(updated.summary || "");
        setContent(updated.content || "");
        if (updated.suggestedCategoryId) setCategoryId(updated.suggestedCategoryId);
        if (updated.tags) setTagsInput(updated.tags.join(", "));
        if (updated.seoFocusKeyword) setSeoFocusKeyword(updated.seoFocusKeyword);
        if (updated.seoTitle) setSeoTitle(updated.seoTitle);
        if (updated.seoDescription) setSeoDescription(updated.seoDescription);
        if (updated.selectedImage) setSelectedImage(updated.selectedImage);

        setArticle((prev) => (prev ? { ...prev, ...updated } : null));
      }
      setSuccessMessage(
        force
          ? "Notícia processada e campos atualizados com sucesso!"
          : "Conteúdo e mídia reescritos com sucesso pela IA!"
      );
      trackEvent("article_generated", { content_type: "rss_rewrite" });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro na IA.");
    } finally {
      setIsProcessingAi(false);
    }
  };

  const insertHtmlAtCursor = (htmlSnippet: string) => {
    const textarea = contentRef.current;
    if (!textarea) {
      setContent((prev) => `${prev.trim()}\n\n${htmlSnippet}`);
      return;
    }

    const start = textarea.selectionStart ?? content.length;
    const before = content.slice(0, start);
    const after = content.slice(start);
    const nextContent = `${before}${before && !before.endsWith("\n") ? "\n\n" : ""}${htmlSnippet}${after && !after.startsWith("\n") ? "\n\n" : ""}${after}`;
    setContent(nextContent);
  };

  // Action: Upload Cover Image
  const handleUploadCoverImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingCover(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const preparedFile = await compressImageFileForUpload(file);
      const formData = new FormData();
      formData.append("file", preparedFile);
      formData.append("generateModified", "true");

      const uploadRes = await fetch("/api/images/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadData.error || "Erro ao enviar foto de capa.");
      }

      const patchRes = await fetch(`/api/articles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalImageUrl: uploadData.imageUrl,
          modifiedImageUrl: uploadData.modifiedImageUrl || null,
          selectedImage: "ORIGINAL",
        }),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        throw new Error(patchData.error || "Erro ao salvar foto de capa na matéria.");
      }

      setSelectedImage("ORIGINAL");
      setArticle((prev) =>
        prev
          ? {
              ...prev,
              originalImageUrl: uploadData.imageUrl,
              modifiedImageUrl: uploadData.modifiedImageUrl || prev.modifiedImageUrl,
              selectedImage: "ORIGINAL",
            }
          : null
      );
      setSuccessMessage("Foto de capa enviada e aplicada com sucesso!");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao enviar foto de capa.");
    } finally {
      setIsUploadingCover(false);
      if (coverFileInputRef.current) {
        coverFileInputRef.current.value = "";
      }
    }
  };

  // Action: Upload & Insert Photo in Article Body
  const handleUploadBodyImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingBodyImage(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const preparedFile = await compressImageFileForUpload(file);
      const formData = new FormData();
      formData.append("file", preparedFile);
      formData.append("generateModified", "false");

      const uploadRes = await fetch("/api/images/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadData.error || "Erro ao enviar foto para o corpo da matéria.");
      }

      const safeAlt = (title || article?.originalTitle || "Foto da matéria")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      const figureHtml = `<figure class="wp-block-image"><img src="${uploadData.imageUrl}" alt="${safeAlt}" /></figure>`;
      insertHtmlAtCursor(figureHtml);
      setSuccessMessage("Foto enviada e inserida no corpo da matéria! Clique em Salvar Rascunho para gravar.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao enviar foto para a matéria.");
    } finally {
      setIsUploadingBodyImage(false);
      if (bodyFileInputRef.current) {
        bodyFileInputRef.current.value = "";
      }
    }
  };

  // Action: Generate or Regenerate Image with AI on-demand
  const handleGenerateImage = async (alsoInsertInBody = false) => {
    setIsGeneratingImage(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(`/api/articles/${id}/generate-image`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          style: aiImageStyle,
          title,
          summary,
          content,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao gerar imagem com IA.");

      setSelectedImage("AI_GENERATED");
      const generatedUrl = data.imageUrl || data.article?.generatedImageUrl;

      if (data.article) {
        setArticle((prev) => (prev ? { ...prev, ...data.article } : null));
      } else if (data.imageUrl) {
        setArticle((prev) =>
          prev
            ? {
                ...prev,
                generatedImageUrl: data.imageUrl,
                imagePrompt: data.prompt,
                selectedImage: "AI_GENERATED",
              }
            : null
        );
      }

      if (alsoInsertInBody && generatedUrl) {
        const safeAlt = (title || article?.originalTitle || "Ilustração da matéria")
          .replace(/"/g, "&quot;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        insertHtmlAtCursor(
          `<figure class="wp-block-image"><img src="${generatedUrl}" alt="${safeAlt}" /></figure>`
        );
        setSuccessMessage("Foto criada através da matéria com IA e inserida no texto!");
      } else {
        setSuccessMessage("Nova foto criada através da matéria com sucesso pela IA!");
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao gerar imagem com IA.");
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // Action: Reject Article
  const handleReject = async () => {
    if (!confirmReject) {
      setConfirmReject(true);
      return;
    }

    setIsRejecting(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/articles/${id}/reject`, { method: "POST" });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Erro ao rejeitar notícia.");

      setSuccessMessage("Notícia marcada como REJEITADA.");
      router.push("/dashboard");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao rejeitar notícia.");
      setIsRejecting(false);
      setConfirmReject(false);
    }
  };

  // Action: Approve & Publish (or Update if already PUBLISHED)
  const handleApprove = async (forceNewPost = false) => {
    if (!title.trim()) {
      setErrorMessage("O Título é obrigatório para aprovação.");
      return;
    }
    if (!content.trim()) {
      setErrorMessage("O Conteúdo do artigo é obrigatório para aprovação.");
      return;
    }
    if (!wordpressSiteId) {
      setErrorMessage("Selecione um Site WordPress antes de aprovar.");
      return;
    }
    if (!categoryId) {
      setErrorMessage("Selecione uma Categoria do WordPress antes de aprovar.");
      return;
    }

    setIsApproving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setWpPostNotFound(false);

    await handleSaveDraft();

    try {
      const res = await fetch(`/api/articles/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedImage, forceNewPost }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.code === "WORDPRESS_POST_NOT_FOUND") {
          setWpPostNotFound(true);
        }
        throw new Error(data.error || "Erro ao publicar no WordPress.");
      }

      const wasUpdate = Boolean(data.updated);
      setSuccessMessage(
        wasUpdate
          ? "Matéria atualizada com sucesso no WordPress!"
          : "Artigo APROVADO e publicado com sucesso no WordPress!"
      );
      trackEvent("article_published", { destination_type: "wordpress" });
      setArticle((prev) =>
        prev
          ? {
              ...prev,
              status: "PUBLISHED",
              needsRepublish: false,
              scheduledAt: null,
              scheduleLastError: null,
              lastPublishedAt: new Date().toISOString(),
              wordpressPostId: data.wordpressPostId ?? prev.wordpressPostId,
              wordpressPostUrl: data.wordpressPostUrl ?? prev.wordpressPostUrl,
            }
          : null
      );

      if (!wasUpdate) {
        setTimeout(() => {
          router.push("/articles?status=PUBLISHED");
        }, 1500);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao publicar.");
    } finally {
      setIsApproving(false);
    }
  };

  // Action: Open Schedule Modal after validating fields
  const handleOpenScheduleModal = () => {
    setErrorMessage(null);
    if (!title.trim()) {
      setErrorMessage("O Título é obrigatório para agendar a postagem.");
      return;
    }
    if (!content.trim()) {
      setErrorMessage("O Conteúdo do artigo é obrigatório para agendar a postagem.");
      return;
    }
    if (!wordpressSiteId) {
      setErrorMessage("Selecione um Site WordPress antes de agendar.");
      return;
    }
    if (!categoryId) {
      setErrorMessage("Selecione uma Categoria do WordPress antes de agendar.");
      return;
    }
    setIsScheduleModalOpen(true);
  };

  // Action: Confirm Schedule
  const handleConfirmSchedule = async (scheduledAtIso: string) => {
    setIsScheduling(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    await handleSaveDraft();

    try {
      const res = await fetch(`/api/articles/${id}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledAt: scheduledAtIso,
          timezone: "America/Sao_Paulo",
          selectedImage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao agendar postagem.");
      }

      setArticle((prev) =>
        prev
          ? {
              ...prev,
              status: "SCHEDULED",
              scheduledAt: data.article?.scheduledAt || scheduledAtIso,
              scheduledTimezone: data.article?.scheduledTimezone || "America/Sao_Paulo",
              scheduleLastError: null,
              publishOrigin: "SCHEDULED",
            }
          : null
      );
      setIsScheduleModalOpen(false);
      setSuccessMessage("Postagem agendada com sucesso! Ela será publicada automaticamente no horário definido.");
    } finally {
      setIsScheduling(false);
    }
  };

  // Action: Cancel Schedule
  const handleCancelSchedule = async () => {
    setIsCancelingSchedule(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(`/api/articles/${id}/schedule`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao cancelar agendamento.");
      }

      setArticle((prev) =>
        prev
          ? {
              ...prev,
              status: "PENDING",
              scheduledAt: null,
              scheduleLastError: null,
            }
          : null
      );
      setSuccessMessage("Agendamento cancelado. A matéria voltou para Pendentes.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao cancelar agendamento.");
    } finally {
      setIsCancelingSchedule(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <Skeleton className="h-96 rounded-xl lg:col-span-2" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <Card className="p-8 text-center max-w-md space-y-4">
          <h2 className="font-heading text-lg font-bold text-foreground">Notícia não encontrada</h2>
          <p className="font-sans text-xs text-muted-foreground">O artigo pode ter sido excluído ou você não possui permissão para visualizá-lo.</p>
          <Link href="/dashboard">
            <Button variant="default">Voltar ao Dashboard</Button>
          </Link>
        </Card>
      </div>
    );
  }

  // If this is an affiliate/commercial article, render AffiliateArticleEditor
  if (article.commercialType && article.commercialType !== "STANDARD") {
    return (
      <div className="min-h-screen bg-background text-foreground font-sans pb-16 transition-colors duration-200">
        <div className="border-b border-border bg-surface px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="p-2 rounded-lg hover:bg-surface-muted transition-colors text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="font-heading text-base font-bold text-foreground">Editor de Artigo Comercial</h1>
              <p className="text-xs text-muted-foreground">Tipo: {article.commercialType}</p>
            </div>
          </div>
          <div>
            <Badge variant="purple">
              Módulo Comercial & Afiliados
            </Badge>
          </div>
        </div>

        <AffiliateArticleEditor
          articleId={article.id}
          initialTitle={article.title || article.originalTitle || ""}
          initialSummary={article.summary || ""}
          initialContent={
            article.content && article.content.includes("gerafeed-block:")
              ? article.content
              : article.canonicalContent
              ? documentToEditorHtml(article.canonicalContent)
              : article.content || ""
          }
          initialCommercialType={article.commercialType}
          initialStatus={article.status}
          initialSeoFocusKeyword={article.seoFocusKeyword || ""}
          initialSeoTitle={article.seoTitle || ""}
          initialSeoDescription={article.seoDescription || ""}
          initialTags={article.tags || []}
          initialProducts={article.articleProducts || []}
          initialCanonicalDocument={article.canonicalContent || null}
          initialNeedsRepublish={article.needsRepublish || false}
          initialScheduledAt={article.scheduledAt || null}
          initialWordpressPostUrl={article.wordpressPostUrl || null}
          canSchedule={article.canSchedule ?? false}
          initialWordpressSiteId={article.wordpressSiteId}
          initialCategoryId={article.categoryId || article.suggestedCategoryId}
          initialOriginalImageUrl={article.originalImageUrl || article.modifiedImageUrl || null}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans pb-16 transition-colors duration-200">
      {/* Header Sticky */}
      <header className="border-b border-border bg-surface/90 backdrop-blur lg:sticky lg:top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0 w-full lg:w-auto">
            <Link
              href="/dashboard"
              className="p-2 rounded-xl bg-surface-muted hover:bg-muted text-foreground transition-colors shrink-0"
              title="Voltar ao Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-heading text-lg sm:text-xl font-bold text-foreground tracking-tight">Revisão Editorial</h1>
                {article.status === "PENDING" && (
                  <Badge variant="warning" size="sm">
                    Pendente
                  </Badge>
                )}
                {article.status === "SCHEDULED" && (
                  <Badge variant="purple" size="sm" className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Agendada
                  </Badge>
                )}
                {article.status === "PUBLISHED" && (
                  <Badge variant="success" size="sm">
                    Publicada
                  </Badge>
                )}
                {article.status === "REJECTED" && (
                  <Badge variant="danger" size="sm">
                    Rejeitada
                  </Badge>
                )}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                <span>Fonte: {article.source?.name || (article.originalUrl ? "Fonte RSS" : "Pauta / Texto Manual")}</span>
                <span>•</span>
                <span>
                  Publicação:{" "}
                  {article.originalPublishedAt
                    ? new Date(article.originalPublishedAt).toLocaleDateString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "Data não informada pela fonte"}
                </span>
              </p>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                value={completionLevel}
                onChange={(e) => setCompletionLevel(e.target.value as "" | CompletionLevel)}
                className="h-10 px-3 text-xs sm:text-sm rounded-xl border border-border bg-surface text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary flex-1 sm:flex-initial"
                title="Escolha o nível de complemento da IA"
              >
                <option value="">IA: Reescrita Padrão RSS</option>
                <option value="FORMAT_ONLY">Nível: Formatar (Sem alterar texto)</option>
                <option value="LIGHT">Nível: Leve (Pequenos ajustes)</option>
                <option value="MEDIUM">Nível: Média (Trechos de apoio IA)</option>
                <option value="LARGE">Nível: Grande (Complementação ampla IA)</option>
              </select>

              <Button
                variant="outline"
                size="md"
                onClick={() => handleProcessAi(false)}
                isLoading={isProcessingAi}
                leadingIcon={<Sparkles className="w-4 h-4 text-primary" />}
              >
                {completionLevel ? "Completar com IA" : "Reescrever com IA"}
              </Button>
            </div>

            <Button
              variant="secondary"
              size="md"
              onClick={handleSaveDraft}
              isLoading={isSaving}
              leadingIcon={<Save className="w-4 h-4" />}
            >
              Salvar Rascunho
            </Button>

            {article.status !== "PUBLISHED" && (
              <Button
                variant="ghost"
                size="md"
                onClick={handleReject}
                isLoading={isRejecting}
                className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                leadingIcon={<XCircle className="w-4 h-4" />}
              >
                {confirmReject ? "Confirmar Rejeição?" : "Rejeitar"}
              </Button>
            )}

            {article.status !== "PUBLISHED" && (
              <Button
                variant="outline"
                size="md"
                onClick={handleOpenScheduleModal}
                isLoading={isScheduling}
                className="w-full sm:w-auto border-primary/40 text-primary hover:bg-primary/5"
                leadingIcon={<Calendar className="w-4 h-4" />}
              >
                {article.status === "SCHEDULED" ? "Reagendar" : "Agendar Postagem"}
              </Button>
            )}

            <Button
              variant="gradient"
              size="md"
              onClick={() => handleApprove(false)}
              isLoading={isApproving}
              className="w-full sm:w-auto"
              leadingIcon={
                article.status === "PUBLISHED" ? (
                  <RefreshCw className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )
              }
            >
              {article.status === "PUBLISHED"
                ? "Salvar e Atualizar no WordPress"
                : article.status === "SCHEDULED"
                ? "Publicar Agora"
                : "Aprovar e Publicar"}
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Alerts */}
        {relevanceWarning && (
          <Alert
            variant="warning"
            title="Classificação de Relevância Baixa pela IA"
            onClose={() => setRelevanceWarning(null)}
          >
            <div className="space-y-3">
              <p>{relevanceWarning.message}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => handleProcessAi(true)}
                  isLoading={isProcessingAi}
                  className="bg-amber-600 hover:bg-amber-700 text-white dark:bg-amber-500 dark:hover:bg-amber-600 border-none text-xs font-semibold"
                >
                  Processar mesmo assim
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRelevanceWarning(null)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
              </div>
            </div>
          </Alert>
        )}

        {errorMessage && (
          <Alert variant="destructive" onClose={() => setErrorMessage(null)}>
            <div className="space-y-2">
              <p>{errorMessage}</p>
              {wpPostNotFound && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleApprove(true)}
                  isLoading={isApproving}
                  className="bg-surface text-foreground"
                >
                  Publicar como Novo Post no WordPress
                </Button>
              )}
            </div>
          </Alert>
        )}

        {successMessage && (
          <Alert variant="success" onClose={() => setSuccessMessage(null)}>
            {successMessage}
          </Alert>
        )}

        {/* Banner: Matéria Agendada */}
        {article.status === "SCHEDULED" && article.scheduledAt && (
          <Card className="p-4 bg-purple-500/5 border border-purple-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Clock className="w-4 h-4 text-purple-500 shrink-0" />
                <span>
                  Agendada para{" "}
                  {new Date(article.scheduledAt).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  (Horário de Brasília)
                </span>
              </div>
              {article.scheduleLastError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Último erro de tentativa: {article.scheduleLastError}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenScheduleModal}
                leadingIcon={<Calendar className="w-3.5 h-3.5" />}
              >
                Alterar Data/Hora
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCancelSchedule}
                isLoading={isCancelingSchedule}
                className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
              >
                Cancelar Agendamento
              </Button>
            </div>
          </Card>
        )}

        {/* Banner: Matéria Já Publicada no WordPress */}
        {article.status === "PUBLISHED" && (
          <Card className="p-4 bg-emerald-500/5 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-foreground">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Matéria publicada no WordPress</span>
                {article.wordpressPostId && (
                  <Badge variant="outline" size="sm">
                    Post #{article.wordpressPostId}
                  </Badge>
                )}
                {article.needsRepublish && (
                  <Badge variant="warning" size="sm">
                    Alterações pendentes de sincronização
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {article.lastPublishedAt
                  ? `Última sincronização: ${new Date(article.lastPublishedAt).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                    })}. `
                  : ""}
                Qualquer edição feita aqui pode ser enviada para atualizar o mesmo post no WordPress sem duplicá-lo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {article.wordpressPostUrl && (
                <a
                  href={article.wordpressPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    leadingIcon={<ExternalLink className="w-3.5 h-3.5 text-primary" />}
                  >
                    Abrir no WordPress
                  </Button>
                </a>
              )}
            </div>
          </Card>
        )}

        {/* 2-Column Editor Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Editorial Form (2/3) */}
          <div className="lg:col-span-2 space-y-6">
            <Card className="p-4 sm:p-6 space-y-5 shadow-xs">
              <CardHeader className="p-0 border-b border-border pb-3">
                <CardTitle className="text-base font-bold text-foreground">
                  Conteúdo Editorial
                </CardTitle>
              </CardHeader>

              {/* Title Input */}
              <FormField label="Título Editorial" required>
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título atraente para publicação..."
                />
              </FormField>

              {/* Site WordPress Select */}
              <FormField
                label="Site WordPress Destino"
                required
                description={
                  article.status === "PUBLISHED"
                    ? "Site travado porque a matéria já está publicada neste destino."
                    : undefined
                }
              >
                <Select
                  value={wordpressSiteId}
                  disabled={article.status === "PUBLISHED"}
                  onChange={(e) => {
                    setWordpressSiteId(e.target.value);
                    setCategoryId(""); // Reset category when site changes
                  }}
                >
                  <option value="">-- Selecione um Site --</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name} {site.isDefault ? "(Padrão)" : ""}
                    </option>
                  ))}
                </Select>
              </FormField>

              {/* Category Select */}
              <FormField label="Categoria no WordPress" required>
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">-- Selecione uma Categoria --</option>
                  {categories
                    .filter((cat) => !wordpressSiteId || cat.wordpressSiteId === wordpressSiteId)
                    .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} (slug: {cat.slug})
                    </option>
                  ))}
                </Select>
                {article.suggestedCategory && (
                  <p className="text-[11px] text-primary mt-1 font-medium">
                    Sugestão da IA: <strong>{article.suggestedCategory.name}</strong>
                  </p>
                )}
              </FormField>

              {/* Summary Input */}
              <FormField label="Resumo / Excerpt">
                <Textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Resumo curto da notícia..."
                />
              </FormField>

              {/* Content Input */}
              <FormField label="Corpo do Artigo (HTML)" required>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                  <AffiliateBlockManager
                    content={content}
                    onChangeContent={setContent}
                    textareaRef={contentRef}
                    articleProducts={article.articleProducts}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={bodyFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadBodyImage}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => bodyFileInputRef.current?.click()}
                      isLoading={isUploadingBodyImage}
                      leadingIcon={<Upload className="w-3.5 h-3.5 text-primary" />}
                    >
                      Enviar Foto no Texto
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (article.generatedImageUrl) {
                          const safeAlt = (title || article.originalTitle || "Ilustração da matéria")
                            .replace(/"/g, "&quot;")
                            .replace(/</g, "&lt;")
                            .replace(/>/g, "&gt;");
                          insertHtmlAtCursor(
                            `<figure class="wp-block-image"><img src="${article.generatedImageUrl}" alt="${safeAlt}" /></figure>`
                          );
                          setSuccessMessage("Foto criada por IA inserida no corpo do texto!");
                        } else {
                          handleGenerateImage(true);
                        }
                      }}
                      isLoading={isGeneratingImage}
                      leadingIcon={<Sparkles className="w-3.5 h-3.5 text-purple-500" />}
                    >
                      {article.generatedImageUrl
                        ? "Inserir Foto IA no Texto"
                        : "Criar Foto IA no Texto"}
                    </Button>
                  </div>
                </div>
                <Textarea
                  ref={contentRef}
                  rows={12}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="<p>Conteúdo do artigo em HTML...</p>"
                  className="font-mono"
                />
              </FormField>

              {/* Tags Input */}
              <FormField label="Tags (separadas por vírgula)">
                <Input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="tecnologia, inovacao, ai"
                  leadingIcon={<Tag className="w-3.5 h-3.5 text-primary" />}
                />
              </FormField>
            </Card>

            {/* Featured Media Selection Panel */}
            <Card className="p-4 sm:p-6 space-y-4 shadow-xs">
              <CardHeader className="p-0 border-b border-border pb-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-base font-bold text-foreground flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-primary" />
                    Mídia Destacada (Capa)
                  </CardTitle>
                  <Badge variant="outline" size="sm">
                    Ativa: <strong className="uppercase ml-1 text-primary">{selectedImage}</strong>
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadCoverImage}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => coverFileInputRef.current?.click()}
                    isLoading={isUploadingCover}
                    leadingIcon={<Upload className="w-3.5 h-3.5 text-primary" />}
                  >
                    Enviar Foto de Capa
                  </Button>

                  <select
                    value={aiImageStyle}
                    onChange={(e) => setAiImageStyle(e.target.value as ImageStyle)}
                    className="h-10 px-3 text-xs sm:text-sm rounded-xl border border-border bg-surface text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                    title="Estilo visual para criar foto pela matéria"
                  >
                    <option value="REALISTIC">Estilo: Realista</option>
                    <option value="DRAWING">Estilo: Ilustração / Desenho</option>
                    <option value="CARTOON">Estilo: Cartoon 3D</option>
                    <option value="SATIRICAL_CARTOON">Estilo: Sátira / Charge</option>
                    <option value="CUSTOM">Estilo: Personalizado</option>
                  </select>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleGenerateImage(false)}
                    isLoading={isGeneratingImage}
                    leadingIcon={<Sparkles className="w-3.5 h-3.5 text-purple-500" />}
                  >
                    {article.generatedImageUrl
                      ? "Regenerar Foto pela Matéria"
                      : "Criar Foto pela Matéria"}
                  </Button>
                </div>
              </CardHeader>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Option 1: Original / Uploaded Image */}
                {article.originalImageUrl ? (
                  <div
                    onClick={() => setSelectedImage("ORIGINAL")}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      selectedImage === "ORIGINAL"
                        ? "bg-primary/5 border-primary shadow-xs ring-1 ring-primary/20"
                        : "bg-surface border-border hover:border-muted-foreground/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground truncate">
                        <input
                          type="radio"
                          name="selectedImage"
                          checked={selectedImage === "ORIGINAL"}
                          onChange={() => setSelectedImage("ORIGINAL")}
                          className="accent-primary"
                        />
                        Original / Enviada
                      </span>
                      {selectedImage === "ORIGINAL" && (
                        <Badge variant="outline" size="sm" className="shrink-0">
                          ATIVA
                        </Badge>
                      )}
                    </div>
                    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-surface-muted border border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={article.originalImageUrl}
                        alt="Imagem Original"
                        className="object-cover w-full h-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-surface-muted/30 border border-dashed border-border flex flex-col items-center justify-center text-center space-y-2">
                    <p className="text-[11px] text-muted-foreground italic">
                      Sem foto de capa enviada ou do RSS.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => coverFileInputRef.current?.click()}
                      isLoading={isUploadingCover}
                      leadingIcon={<Plus className="w-3.5 h-3.5" />}
                      className="text-xs"
                    >
                      Enviar Foto
                    </Button>
                  </div>
                )}

                {/* Option 2: Modified Image (Sharp) */}
                {article.modifiedImageUrl ? (
                  <div
                    onClick={() => setSelectedImage("MODIFIED")}
                    className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      selectedImage === "MODIFIED"
                        ? "bg-primary/5 border-primary shadow-xs ring-1 ring-primary/20"
                        : "bg-surface border-border hover:border-muted-foreground/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground truncate">
                        <input
                          type="radio"
                          name="selectedImage"
                          checked={selectedImage === "MODIFIED"}
                          onChange={() => setSelectedImage("MODIFIED")}
                          className="accent-primary"
                        />
                        Invertida (Sharp)
                      </span>
                      {selectedImage === "MODIFIED" && (
                        <Badge variant="outline" size="sm" className="shrink-0">
                          ATIVA
                        </Badge>
                      )}
                    </div>
                    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-surface-muted border border-border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={article.modifiedImageUrl}
                        alt="Imagem Modificada"
                        className="object-cover w-full h-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-surface-muted/30 border border-border flex items-center justify-center text-center">
                    <p className="text-[11px] text-muted-foreground italic">
                      Inversão Sharp não gerada ainda.
                    </p>
                  </div>
                )}

                {/* Option 3: AI Generated Image ("Criar Foto através da Matéria") */}
                <div>
                  {article.generatedImageUrl ? (
                    <div
                      onClick={() => setSelectedImage("AI_GENERATED")}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2 h-full ${
                        selectedImage === "AI_GENERATED"
                          ? "bg-purple-500/10 border-purple-500 shadow-xs ring-1 ring-purple-500/30"
                          : "bg-surface border-border hover:border-muted-foreground/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground truncate">
                          <input
                            type="radio"
                            name="selectedImage"
                            checked={selectedImage === "AI_GENERATED"}
                            onChange={() => setSelectedImage("AI_GENERATED")}
                            className="accent-purple-500"
                          />
                          Criada pela Matéria (IA)
                        </span>
                        {selectedImage === "AI_GENERATED" ? (
                          <Badge variant="purple" size="sm" className="shrink-0">
                            ATIVA
                          </Badge>
                        ) : (
                          <Badge variant="outline" size="sm" className="shrink-0">
                            IA
                          </Badge>
                        )}
                      </div>
                      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-surface-muted border border-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={article.generatedImageUrl}
                          alt="Imagem Gerada com IA"
                          className="object-cover w-full h-full"
                        />
                      </div>
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={isGeneratingImage}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleGenerateImage(false);
                          }}
                          className="text-[10px] font-medium text-purple-600 dark:text-purple-400 hover:underline disabled:opacity-50"
                        >
                          {isGeneratingImage ? "Regerando..." : "Regerar com este estilo"}
                        </button>
                        {article.imagePrompt && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowPromptModal(!showPromptModal);
                            }}
                            className="text-[10px] text-purple-600 dark:text-purple-400 hover:underline"
                          >
                            {showPromptModal ? "Ocultar Prompt" : "Ver Prompt"}
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-purple-500/5 border border-dashed border-purple-500/30 flex flex-col items-center justify-center text-center space-y-2 h-full">
                      <Sparkles className="w-5 h-5 text-purple-500" />
                      <p className="text-[11px] text-muted-foreground">
                        Crie uma foto exclusiva com base no conteúdo desta matéria.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleGenerateImage(false)}
                        isLoading={isGeneratingImage}
                        className="text-xs"
                      >
                        Criar Foto pela Matéria
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Prompt Expandível */}
              {showPromptModal && article.imagePrompt && (
                <div className="p-3 rounded-xl bg-surface-muted/60 border border-border space-y-1">
                  <p className="text-[11px] font-semibold text-foreground">Prompt de IA Utilizado:</p>
                  <p className="text-[10px] text-muted-foreground font-mono leading-relaxed bg-surface p-2 rounded-md border border-border">
                    {article.imagePrompt}
                  </p>
                </div>
              )}
            </Card>
          </div>

          {/* SEO & Reference Column (1/3) */}
          <div className="space-y-6">
            {/* SEO Settings Panel */}
            <Card className="p-4 sm:p-6 space-y-5 shadow-xs">
              <CardHeader className="p-0 border-b border-border pb-3">
                <CardTitle className="text-base font-bold text-foreground flex items-center gap-1.5">
                  <Search className="w-4 h-4 text-primary" />
                  Configurações de SEO (Yoast)
                </CardTitle>
              </CardHeader>

              <FormField label="Palavra-Chave Foco (Focus Keyword)">
                <Input
                  type="text"
                  value={seoFocusKeyword}
                  onChange={(e) => setSeoFocusKeyword(e.target.value)}
                  placeholder="Palavra-chave principal..."
                />
              </FormField>

              <FormField label="Título SEO (Meta Title)">
                <Input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Título para ferramentas de busca..."
                />
              </FormField>

              <FormField label="Meta Descrição">
                <Textarea
                  rows={4}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder="Descrição exibida no Google (120-155 caracteres)..."
                />
              </FormField>
            </Card>

            {/* Original RSS / Manual Pauta Reference Panel */}
            <Card className="p-4 sm:p-6 space-y-3 shadow-xs">
              <CardHeader className="p-0 border-b border-border pb-3">
                <CardTitle className="text-base font-bold text-foreground flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-primary" />
                  {article.originalUrl ? "Matéria Original (RSS)" : "Texto Base / Pauta Original"}
                </CardTitle>
              </CardHeader>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">{article.originalTitle}</p>
                <p className="text-[11px] text-muted-foreground flex items-center gap-2">
                  <span>Fonte: {article.source?.name || (article.originalUrl ? "Fonte RSS" : "Criação Manual / Pauta")}</span>
                  <span>•</span>
                  <span>
                    Publicação:{" "}
                    {article.originalPublishedAt
                      ? new Date(article.originalPublishedAt).toLocaleDateString("pt-BR", {
                          timeZone: "America/Sao_Paulo",
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Data não informada pela fonte"}
                  </span>
                </p>
              </div>

              {article.originalDescription && (
                <p className="text-xs text-muted-foreground line-clamp-4 bg-surface-muted/60 p-3 rounded-lg border border-border leading-relaxed">
                  {article.originalDescription}
                </p>
              )}

              {article.originalUrl && (
                <a
                  href={article.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline pt-1 font-medium"
                >
                  Ver notícia original na íntegra <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </Card>
          </div>
        </div>
      </main>

      <ScheduleArticleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        onConfirm={handleConfirmSchedule}
        initialScheduledAt={article.scheduledAt}
        isSubmitting={isScheduling}
        canSchedule={article.canSchedule ?? false}
        articleTitle={title || article.originalTitle}
      />
    </div>
  );
}
