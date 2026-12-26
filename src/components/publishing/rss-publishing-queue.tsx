"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  RefreshCw,
  Newspaper,
  ExternalLink,
  Edit3,
  FolderSync,
  Filter,
  RotateCcw,
  Globe,
  Calendar,
  Layers,
  Sparkles,
  FileEdit,
  Clock,
  CheckCircle2,
  Search,
  Bot,
  Send,
  XCircle,
} from "lucide-react";

import { PageHeader } from "@/components/design-system/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { useDebounce } from "@/hooks/use-debounce";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { FormField } from "@/components/design-system/form-field";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { trackEvent } from "@/lib/analytics";

interface Article {
  id: string;
  originalTitle: string;
  title: string | null;
  summary: string | null;
  originalUrl: string;
  originalPublishedAt: string | null;
  createdAt: string;
  status: "PENDING" | "SCHEDULED" | "PUBLISHED" | "REJECTED";
  aiScore: number | null;
  wordpressPostId?: number | null;
  wordpressPostUrl?: string | null;
  lastPublishedAt?: string | null;
  needsRepublish?: boolean;
  scheduledAt?: string | null;
  scheduleLastError?: string | null;
  publishOrigin?: "MANUAL" | "SCHEDULED" | "AUTO_POST";
  source?: { id: string; name: string; creditName?: string | null } | null;
  wordpressSite?: { id: string; name: string; url: string } | null;
  suggestedCategory: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
}

interface SourceOption {
  id: string;
  name: string;
}

interface WordPressSiteOption {
  id: string;
  name: string;
}

function DebouncedDateInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [localVal, setLocalVal] = useState(value);
  const debouncedVal = useDebounce(localVal, 400);

  // Sync when prop value changes from outside (e.g. reset filters)
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setLocalVal(value);
  }

  useEffect(() => {
    if (debouncedVal !== value) {
      onChange(debouncedVal);
    }
  }, [debouncedVal, onChange, value]);

  return (
    <Input
      type="date"
      value={localVal}
      onChange={(e) => setLocalVal(e.target.value)}
    />
  );
}

export function RssPublishingQueue() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-muted-foreground animate-pulse">
          Carregando fila de notícias...
        </div>
      }
    >
      <RssPublishingQueueContent />
    </Suspense>
  );
}

function RssPublishingQueueContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawStatus = searchParams.get("status");
  const rawSource = searchParams.get("sourceId") || searchParams.get("feed") || "ALL";
  const rawWp = searchParams.get("wordpressSiteId") || searchParams.get("wordpress") || "ALL";
  const rawOrigin = searchParams.get("publishOrigin") || "ALL";
  const rawSearch = searchParams.get("search") || "";
  const rawStart = searchParams.get("startDate") || "";
  const rawEnd = searchParams.get("endDate") || "";

  const statusFilter =
    rawStatus && ["PENDING", "SCHEDULED", "PUBLISHED", "REJECTED", "ALL"].includes(rawStatus.toUpperCase())
      ? rawStatus.toUpperCase()
      : "PENDING";
  const sourceFilter = rawSource;
  const wpFilter = rawWp;
  const originFilter = rawOrigin;
  const searchQuery = rawSearch;
  const startDate = rawStart;
  const endDate = rawEnd;

  const [availableSources, setAvailableSources] = useState<SourceOption[]>([]);
  const [availableWpSites, setAvailableWpSites] = useState<WordPressSiteOption[]>([]);

  const [articles, setArticles] = useState<Article[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({
    PENDING: 0,
    SCHEDULED: 0,
    PUBLISHED: 0,
    REJECTED: 0,
    ALL: 0,
  });
  const [searchInput, setSearchInput] = useState(rawSearch);
  const debouncedSearch = useDebounce(searchInput, 400);
  const [isPublishingNowId, setIsPublishingNowId] = useState<string | null>(null);
  const [isCancelingScheduleId, setIsCancelingScheduleId] = useState<string | null>(null);
  const [isProcessingRss, setIsProcessingRss] = useState(false);
  const [isSyncingWp, setIsSyncingWp] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<React.ReactNode | null>(null);
  const [successMessage, setSuccessMessage] = useState<React.ReactNode | null>(null);
  const [relevanceWarning, setRelevanceWarning] = useState<{
    articleId: string;
    message: string;
    score: number;
    aiResult?: unknown;
  } | null>(null);
  const [isProcessingAiId, setIsProcessingAiId] = useState<string | null>(null);

  // Load filter options
  useEffect(() => {
    let ignore = false;
    async function loadOptions() {
      try {
        const [sourcesRes, sitesRes] = await Promise.all([
          fetch("/api/sources"),
          fetch("/api/wordpress/sites"),
        ]);

        if (sourcesRes.ok && !ignore) {
          const sourcesData = await sourcesRes.json();
          setAvailableSources(
            Array.isArray(sourcesData)
              ? sourcesData
              : Array.isArray(sourcesData?.sources)
              ? sourcesData.sources
              : []
          );
        }
        if (sitesRes.ok && !ignore) {
          const sitesData = await sitesRes.json();
          setAvailableWpSites(
            Array.isArray(sitesData?.sites)
              ? sitesData.sites
              : Array.isArray(sitesData)
              ? sitesData
              : []
          );
        }
      } catch (err) {
        console.error("Erro ao carregar opções de filtros:", err);
      }
    }
    loadOptions();
    return () => {
      ignore = true;
    };
  }, []);

  // Fetch articles based on query params
  const fetchArticles = async () => {
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("includeCounts", "true");
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (sourceFilter !== "ALL") params.set("sourceId", sourceFilter);
      if (wpFilter !== "ALL") params.set("wordpressSiteId", wpFilter);
      if (originFilter !== "ALL") params.set("publishOrigin", originFilter);
      if (searchQuery) params.set("search", searchQuery);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/articles?${params.toString()}`);
      if (!res.ok) {
        let message = "Falha ao buscar notícias.";
        try {
          const errData = await res.json();
          if (errData?.error && typeof errData.error === "string") {
            message = errData.error;
          }
        } catch {
          // ignore invalid JSON error payload
        }
        throw new Error(message);
      }
      const data = await res.json();
      setArticles(Array.isArray(data) ? data : Array.isArray(data?.articles) ? data.articles : []);
      if (data?.counts) setStatusCounts(data.counts);
    } catch (err) {
      setErrorMessage((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function loadArticles() {
      setErrorMessage(null);
      setIsLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("includeCounts", "true");
        if (statusFilter !== "ALL") params.set("status", statusFilter);
        if (sourceFilter !== "ALL") params.set("sourceId", sourceFilter);
        if (wpFilter !== "ALL") params.set("wordpressSiteId", wpFilter);
        if (originFilter !== "ALL") params.set("publishOrigin", originFilter);
        if (searchQuery) params.set("search", searchQuery);
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);

        const res = await fetch(`/api/articles?${params.toString()}`);
        if (!res.ok) {
          let message = "Falha ao buscar notícias.";
          try {
            const errData = await res.json();
            if (errData?.error && typeof errData.error === "string") {
              message = errData.error;
            }
          } catch {
            // ignore invalid JSON error payload
          }
          throw new Error(message);
        }
        const data = await res.json();
        if (!ignore) {
          setArticles(Array.isArray(data) ? data : Array.isArray(data?.articles) ? data.articles : []);
          if (data?.counts) setStatusCounts(data.counts);
        }
      } catch (err) {
        if (!ignore) {
          setErrorMessage((err as Error).message);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    loadArticles();
    return () => {
      ignore = true;
    };
  }, [statusFilter, sourceFilter, wpFilter, originFilter, searchQuery, startDate, endDate]);

  const updateFilters = (newFilters: {
    status?: string;
    sourceId?: string;
    wordpressSiteId?: string;
    publishOrigin?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (newFilters.status !== undefined) {
      if (newFilters.status === "PENDING") params.delete("status");
      else params.set("status", newFilters.status);
    }
    if (newFilters.sourceId !== undefined) {
      if (newFilters.sourceId === "ALL") params.delete("sourceId");
      else params.set("sourceId", newFilters.sourceId);
    }
    if (newFilters.wordpressSiteId !== undefined) {
      if (newFilters.wordpressSiteId === "ALL") params.delete("wordpressSiteId");
      else params.set("wordpressSiteId", newFilters.wordpressSiteId);
    }
    if (newFilters.publishOrigin !== undefined) {
      if (newFilters.publishOrigin === "ALL") params.delete("publishOrigin");
      else params.set("publishOrigin", newFilters.publishOrigin);
    }
    if (newFilters.search !== undefined) {
      if (!newFilters.search.trim()) params.delete("search");
      else params.set("search", newFilters.search.trim());
    }
    if (newFilters.startDate !== undefined) {
      if (!newFilters.startDate) params.delete("startDate");
      else params.set("startDate", newFilters.startDate);
    }
    if (newFilters.endDate !== undefined) {
      if (!newFilters.endDate) params.delete("endDate");
      else params.set("endDate", newFilters.endDate);
    }

    router.push(`?${params.toString()}`);
  };

  useEffect(() => {
    if (debouncedSearch !== searchQuery) {
      updateFilters({ search: debouncedSearch });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const handleProcessRss = async () => {
    setIsProcessingRss(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/rss/process", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao processar RSS.");

      if (data.processedCount === 0 && data.message?.includes("Nenhuma fonte RSS ativa")) {
        setErrorMessage(
          <span>
            Nenhum feed RSS ativo encontrado. Cadastre suas fontes em{" "}
            <Link href="/settings/sources" className="underline font-bold text-primary">
              Configurações &gt; Fontes RSS
            </Link>.
          </span>
        );
      } else {
        const itemsFound =
          typeof data.itemsFound === "number"
            ? data.itemsFound
            : data.processedCount || 0;
        const itemsInserted =
          typeof data.itemsInserted === "number"
            ? data.itemsInserted
            : data.processedCount || 0;

        if (itemsFound === 0) {
          setSuccessMessage(
            "Coleta finalizada: nenhuma notícia encontrada nos feeds ativos no momento."
          );
        } else if (itemsInserted === 0) {
          setSuccessMessage(
            `Coleta finalizada: ${itemsFound} ${
              itemsFound === 1 ? "notícia encontrada" : "notícias encontradas"
            }, nenhuma nova cadastrada (todas já estavam na fila).`
          );
        } else {
          setSuccessMessage(
            `Coleta finalizada: ${itemsFound} ${
              itemsFound === 1 ? "notícia encontrada" : "notícias encontradas"
            }, ${itemsInserted} ${
              itemsInserted === 1 ? "nova cadastrada" : "novas cadastradas"
            }.`
          );
        }
        fetchArticles();
      }
    } catch (err) {
      setErrorMessage((err as Error).message);
    } finally {
      setIsProcessingRss(false);
    }
  };

  const handleSyncWpCategories = async () => {
    setIsSyncingWp(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch("/api/wordpress/categories/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao sincronizar categorias.");

      setSuccessMessage("Categorias do WordPress sincronizadas com sucesso!");
    } catch (err) {
      const errMsg = (err as Error).message;
      if (errMsg.includes("Configuração do WordPress não encontrada")) {
        setErrorMessage(
          <span>
            Nenhuma configuração do WordPress encontrada. Configure um site WordPress em{" "}
            <Link href="/settings/wordpress" className="underline font-bold text-primary">
              Configurações &gt; WordPress
            </Link>.
          </span>
        );
      } else {
        setErrorMessage(errMsg);
      }
    } finally {
      setIsSyncingWp(false);
    }
  };

  const handleProcessAi = async (articleId: string, force = false, aiResult?: unknown) => {
    setIsProcessingAiId(articleId);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!force) {
      setRelevanceWarning(null);
    }

    try {
      const payload: { force?: boolean; aiResult?: unknown } = {};
      if (force) {
        payload.force = true;
        if (aiResult) {
          payload.aiResult = aiResult;
        }
      }

      const res = await fetch(`/api/articles/${articleId}/process-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.notRelevant || data.message) {
          setRelevanceWarning({
            articleId,
            message: data.message || "Notícia considerada irrelevante pela IA para a área de atuação do portal.",
            score: data.score,
            aiResult: data.aiResult,
          });
          return;
        }
        throw new Error(data.message || data.error || "Erro no processamento de IA.");
      }

      setRelevanceWarning(null);
      setSuccessMessage(
        force
          ? "Artigo processado e campos atualizados com sucesso!"
          : "Artigo processado e reescrito com IA com sucesso!"
      );
      trackEvent("article_generated", { content_type: "rss_rewrite" });
      fetchArticles();
    } catch (err) {
      setErrorMessage((err as Error).message);
    } finally {
      setIsProcessingAiId(null);
    }
  };

  const handleReject = async (articleId: string) => {
    try {
      const res = await fetch(`/api/articles/${articleId}/reject`, { method: "POST" });
      if (!res.ok) throw new Error("Erro ao rejeitar notícia.");

      setSuccessMessage("Notícia rejeitada com sucesso.");
      fetchArticles();
    } catch (err) {
      setErrorMessage((err as Error).message);
    }
  };

  const handleRestoreToPending = async (articleId: string) => {
    try {
      const res = await fetch(`/api/articles/${articleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PENDING" }),
      });
      if (!res.ok) throw new Error("Erro ao restaurar notícia.");

      setSuccessMessage("Notícia restaurada para a fila de pendentes.");
      fetchArticles();
    } catch (err) {
      setErrorMessage((err as Error).message);
    }
  };

  const handlePublishScheduledNow = async (articleId: string) => {
    setIsPublishingNowId(articleId);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/articles/${articleId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao publicar matéria agora.");
      setSuccessMessage("Matéria agendada publicada imediatamente no WordPress!");
      fetchArticles();
    } catch (err) {
      setErrorMessage((err as Error).message);
    } finally {
      setIsPublishingNowId(null);
    }
  };

  const handleCancelSchedule = async (articleId: string) => {
    setIsCancelingScheduleId(articleId);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/articles/${articleId}/schedule`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao cancelar agendamento.");
      setSuccessMessage("Agendamento cancelado. A matéria voltou para Pendentes.");
      fetchArticles();
    } catch (err) {
      setErrorMessage((err as Error).message);
    } finally {
      setIsCancelingScheduleId(null);
    }
  };

  const hasActiveFilters =
    statusFilter !== "PENDING" ||
    sourceFilter !== "ALL" ||
    wpFilter !== "ALL" ||
    Boolean(startDate) ||
    Boolean(endDate);

  const articleCount = Array.isArray(articles) ? articles.length : 0;

  return (
    <div className="space-y-6">
      {/* Header com PageHeader */}
      <PageHeader
        title="Publicação de Notícias & Curadoria RSS"
        description="Filtre por destino WordPress e feeds de origem, processe reescritas com IA e revise antes de publicar."
        icon={<Newspaper className="w-5 h-5" />}
        breadcrumb={
          <Link
            href="/publishing"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <Layers className="w-3.5 h-3.5" /> Central de Publicação
          </Link>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Link href="/publishing/manual" className="flex-1 sm:flex-initial">
              <Button
                variant="secondary"
                size="sm"
                className="w-full sm:w-auto whitespace-nowrap"
                leadingIcon={<FileEdit className="w-3.5 h-3.5 text-primary" />}
              >
                Criar Matéria / Pauta
              </Button>
            </Link>

            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncWpCategories}
              isLoading={isSyncingWp}
              className="flex-1 sm:flex-initial whitespace-nowrap"
              leadingIcon={<FolderSync className="w-3.5 h-3.5 text-primary" />}
            >
              Sincronizar Categorias
            </Button>

            <Button
              variant="gradient"
              size="sm"
              onClick={handleProcessRss}
              isLoading={isProcessingRss}
              className="w-full sm:w-auto whitespace-nowrap"
              leadingIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Buscar Novas Notícias
            </Button>
          </div>
        }
      />

      {/* Messages */}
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
                onClick={() =>
                  handleProcessAi(
                    relevanceWarning.articleId,
                    true,
                    relevanceWarning.aiResult
                  )
                }
                isLoading={isProcessingAiId === relevanceWarning.articleId}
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

      {successMessage && (
        <Alert variant="success" onClose={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      {errorMessage && (
        <Alert variant="destructive" onClose={() => setErrorMessage(null)}>
          {errorMessage}
        </Alert>
      )}

      {/* Status Quick Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-surface rounded-2xl border border-border shadow-xs">
        {[
          { key: "PENDING", label: "Pendentes", count: statusCounts.PENDING ?? 0 },
          { key: "SCHEDULED", label: "Agendadas", count: statusCounts.SCHEDULED ?? 0 },
          { key: "PUBLISHED", label: "Publicadas", count: statusCounts.PUBLISHED ?? 0 },
          { key: "REJECTED", label: "Rejeitadas", count: statusCounts.REJECTED ?? 0 },
          { key: "ALL", label: "Todas", count: statusCounts.ALL ?? 0 },
        ].map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => updateFilters({ status: tab.key })}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
                active
                  ? "bg-primary text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-surface-muted/60"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  active ? "bg-white/20 text-white" : "bg-surface-muted text-foreground"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar com Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-foreground uppercase tracking-wider">
            <Filter className="w-4 h-4 text-primary shrink-0" />
            Filtros de Publicação & Destino
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="w-full sm:w-64">
              <Input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por título da matéria..."
                leadingIcon={<Search className="w-4 h-4 text-muted-foreground" />}
              />
            </div>

            {(hasActiveFilters || originFilter !== "ALL" || Boolean(searchQuery)) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  updateFilters({
                    status: "PENDING",
                    sourceId: "ALL",
                    wordpressSiteId: "ALL",
                    publishOrigin: "ALL",
                    search: "",
                    startDate: "",
                    endDate: "",
                  });
                }}
                leadingIcon={<RotateCcw className="w-3.5 h-3.5" />}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Limpar filtros
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 xl:grid-cols-5 gap-3.5">
          {/* Publish Origin */}
          <FormField label="Origem da Publicação" className="md:col-span-2 xl:col-span-1">
            <Select
              value={originFilter}
              onChange={(e) => updateFilters({ publishOrigin: e.target.value })}
            >
              <option value="ALL">Todas as Origens</option>
              <option value="MANUAL">Curadoria Manual</option>
              <option value="SCHEDULED">Agendamento Manual</option>
              <option value="AUTO_POST">Autopostagem RSS</option>
            </Select>
          </FormField>

          {/* WordPress Destination */}
          <FormField label="Destino WordPress" className="md:col-span-2 xl:col-span-1">
            <Select
              value={wpFilter}
              onChange={(e) => updateFilters({ wordpressSiteId: e.target.value })}
            >
              <option value="ALL">Todos os Portais</option>
              {(Array.isArray(availableWpSites) ? availableWpSites : []).map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </Select>
          </FormField>

          {/* Feed/Source */}
          <FormField label="Feed RSS de Origem" className="md:col-span-2 xl:col-span-1">
            <Select
              value={sourceFilter}
              onChange={(e) => updateFilters({ sourceId: e.target.value })}
            >
              <option value="ALL">Todos os Feeds</option>
              {(Array.isArray(availableSources) ? availableSources : []).map((src) => (
                <option key={src.id} value={src.id}>
                  {src.name}
                </option>
              ))}
            </Select>
          </FormField>

          {/* Start Date */}
          <FormField label="Data Inicial" className="md:col-span-3 xl:col-span-1">
            <DebouncedDateInput
              value={startDate}
              onChange={(val) => updateFilters({ startDate: val })}
            />
          </FormField>

          {/* End Date */}
          <FormField label="Data Final" className="md:col-span-3 xl:col-span-1">
            <DebouncedDateInput
              value={endDate}
              onChange={(val) => updateFilters({ endDate: val })}
            />
          </FormField>
        </div>
      </Card>

      {/* Articles Queue List */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <EmptyState
          title="Nenhuma notícia encontrada"
          description="Não há artigos correspondentes aos filtros selecionados. Clique em 'Buscar Novas Notícias' para atualizar a fila de curadoria."
          action={
            <Button
              variant="gradient"
              onClick={handleProcessRss}
              isLoading={isProcessingRss}
              leadingIcon={<RefreshCw className="w-4 h-4" />}
            >
              Buscar Novas Notícias
            </Button>
          }
          secondaryAction={
            <Button
              variant="outline"
              onClick={() => updateFilters({ status: "ALL", sourceId: "ALL", wordpressSiteId: "ALL", startDate: "", endDate: "" })}
            >
              Limpar Filtros
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="text-xs sm:text-sm font-semibold text-muted-foreground flex items-center justify-between">
            <span>
              Mostrando {articleCount} {articleCount === 1 ? "notícia" : "notícias"} na fila
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {(Array.isArray(articles) ? articles : []).map((art) => (
              <Card
                key={art.id}
                className="p-4 sm:p-5 shadow-xs hover:border-primary/40 transition-colors space-y-4 min-w-0 overflow-hidden"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" size="sm">
                        {art.source?.name || (art.originalUrl ? "Feed RSS" : "Pauta Manual")}
                      </Badge>
                      {art.wordpressSite && (
                        <Badge variant="secondary" size="sm" className="flex items-center gap-1">
                          <Globe className="w-3 h-3 text-primary" />
                          {art.wordpressSite.name}
                        </Badge>
                      )}
                      {art.status === "PENDING" && (
                        <Badge variant="warning" size="sm">
                          Pendente
                        </Badge>
                      )}
                      {art.status === "SCHEDULED" && (
                        <Badge variant="purple" size="sm" className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          Agendada
                        </Badge>
                      )}
                      {art.status === "PUBLISHED" && (
                        <Badge variant="success" size="sm" className="flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Publicado
                        </Badge>
                      )}
                      {art.status === "REJECTED" && (
                        <Badge variant="danger" size="sm">
                          Rejeitado
                        </Badge>
                      )}
                      {art.publishOrigin === "AUTO_POST" && (
                        <Badge variant="outline" size="sm" className="flex items-center gap-1 text-purple-600 dark:text-purple-400 border-purple-500/30">
                          <Bot className="w-3 h-3" />
                          Autopostagem
                        </Badge>
                      )}
                      {art.needsRepublish && art.status === "PUBLISHED" && (
                        <Badge variant="warning" size="sm">
                          Edições não sincronizadas
                        </Badge>
                      )}
                    </div>

                    <h3 className="font-heading text-base sm:text-lg font-bold text-foreground leading-snug break-words">
                      {art.title || art.originalTitle || "Sem título"}
                    </h3>
                    {art.status === "SCHEDULED" && art.scheduledAt && (
                      <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        Agendada para{" "}
                        {new Date(art.scheduledAt).toLocaleString("pt-BR", {
                          timeZone: "America/Sao_Paulo",
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {art.scheduleLastError ? ` • Erro: ${art.scheduleLastError}` : ""}
                      </p>
                    )}
                    <p className="font-sans text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                      {art.summary || "Notícia capturada via RSS aguardando reescrita ou revisão editorial."}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2 shrink-0">
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                      {art.status === "PUBLISHED" && art.lastPublishedAt
                        ? new Date(art.lastPublishedAt).toLocaleDateString("pt-BR")
                        : art.originalPublishedAt
                        ? new Date(art.originalPublishedAt).toLocaleDateString("pt-BR")
                        : new Date(art.createdAt).toLocaleDateString("pt-BR")}
                    </div>

                    {art.originalUrl && (
                      <a
                        href={art.originalUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                      >
                        Fonte Original <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Actions toolbar */}
                <div className="pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {art.status === "PENDING" && !art.title && (
                      <Button
                        variant="secondary"
                        size="md"
                        className="w-full sm:w-auto"
                        onClick={() => handleProcessAi(art.id, false)}
                        isLoading={isProcessingAiId === art.id}
                        leadingIcon={<Sparkles className="w-4 h-4 text-primary" />}
                      >
                        Processar com IA
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                    {art.status === "PENDING" && (
                      <>
                        <Button
                          variant="ghost"
                          size="md"
                          onClick={() => handleReject(art.id)}
                          className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex-1 sm:flex-initial"
                        >
                          Rejeitar
                        </Button>
                        <Link href={`/articles/${art.id}`} className="flex-1 sm:flex-initial">
                          <Button
                            variant="gradient"
                            size="md"
                            className="w-full sm:w-auto"
                            leadingIcon={<Edit3 className="w-4 h-4" />}
                          >
                            Revisar & Publicar
                          </Button>
                        </Link>
                      </>
                    )}

                    {art.status === "SCHEDULED" && (
                      <>
                        <Button
                          variant="ghost"
                          size="md"
                          onClick={() => handleCancelSchedule(art.id)}
                          isLoading={isCancelingScheduleId === art.id}
                          className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex-1 sm:flex-initial"
                          leadingIcon={<XCircle className="w-4 h-4" />}
                        >
                          Cancelar
                        </Button>
                        <Button
                          variant="outline"
                          size="md"
                          onClick={() => handlePublishScheduledNow(art.id)}
                          isLoading={isPublishingNowId === art.id}
                          className="flex-1 sm:flex-initial"
                          leadingIcon={<Send className="w-4 h-4 text-primary" />}
                        >
                          Publicar Agora
                        </Button>
                        <Link href={`/articles/${art.id}`} className="flex-1 sm:flex-initial">
                          <Button
                            variant="gradient"
                            size="md"
                            className="w-full sm:w-auto"
                            leadingIcon={<Edit3 className="w-4 h-4" />}
                          >
                            Editar / Reagendar
                          </Button>
                        </Link>
                      </>
                    )}

                    {art.status === "REJECTED" && (
                      <Button
                        variant="outline"
                        size="md"
                        className="w-full sm:w-auto"
                        onClick={() => handleRestoreToPending(art.id)}
                        leadingIcon={<RotateCcw className="w-4 h-4" />}
                      >
                        Restaurar para Pendentes
                      </Button>
                    )}

                    {art.status === "PUBLISHED" && (
                      <>
                        {art.wordpressPostUrl && /^https?:\/\//i.test(art.wordpressPostUrl) && (
                          <a
                            href={art.wordpressPostUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="w-full sm:w-auto"
                          >
                            <Button
                              variant="ghost"
                              size="md"
                              className="w-full sm:w-auto text-primary"
                              leadingIcon={<ExternalLink className="w-4 h-4" />}
                            >
                              Abrir no Site
                            </Button>
                          </a>
                        )}
                        <Link href={`/articles/${art.id}`} className="w-full sm:w-auto">
                          <Button
                            variant="outline"
                            size="md"
                            className="w-full sm:w-auto"
                            leadingIcon={<Edit3 className="w-4 h-4" />}
                          >
                            Editar e Atualizar Post
                          </Button>
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
