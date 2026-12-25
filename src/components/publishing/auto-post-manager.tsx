"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Bot,
  Clock,
  Plus,
  Trash2,
  Save,
  Play,
  Lock,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Rss,
  Globe,
  History,
  Layers,
  ExternalLink,
} from "lucide-react";

import { PageHeader } from "@/components/design-system/page-header";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { FormField } from "@/components/design-system/form-field";

interface Capabilities {
  enabled: boolean;
  maxSchedulesPerDay: number;
  maxPostsPerRun: number;
  maxTotalPerDay: number;
  planName: string;
  maxDailyArticles: number;
  maxMonthlyArticles: number;
}

interface AutoPostConfigData {
  id: string;
  enabled: boolean;
  schedules: string[];
  postsPerRun: number;
  timezone: string;
  wordpressSiteId: string | null;
  defaultCategoryId: string | null;
  sourceIds: string[];
  publishStatus: "publish" | "draft";
  ignoreLowRelevance: boolean;
  minAiScore: number;
  lastRunAt: string | null;
}

interface AutoPostRunData {
  id: string;
  runDate: string;
  slotTime: string;
  triggerType: "CRON" | "MANUAL";
  status: "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "SKIPPED";
  collectedCount: number;
  generatedCount: number;
  publishedCount: number;
  skippedCount: number;
  failedCount: number;
  publishedArticleIds: string[];
  errorSummary: string | null;
  startedAt: string;
  finishedAt: string | null;
}

interface SiteOption {
  id: string;
  name: string;
  url: string;
  isDefault: boolean;
}

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  wordpressSiteId: string | null;
}

interface SourceOption {
  id: string;
  name: string;
  rssUrl: string;
}

export function AutoPostManager() {
  const [isLoading, setIsLoading] = useState(true);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [sources, setSources] = useState<SourceOption[]>([]);
  const [runs, setRuns] = useState<AutoPostRunData[]>([]);

  // Form state
  const [enabled, setEnabled] = useState(false);
  const [schedules, setSchedules] = useState<string[]>(["08:00"]);
  const [newTimeSlot, setNewTimeSlot] = useState("12:00");
  const [postsPerRun, setPostsPerRun] = useState(1);
  const [wordpressSiteId, setWordpressSiteId] = useState("");
  const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [publishStatus, setPublishStatus] = useState<"publish" | "draft">("publish");
  const [ignoreLowRelevance, setIgnoreLowRelevance] = useState(true);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [isRunningNow, setIsRunningNow] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const applyStateData = (data: {
    capabilities?: Capabilities | null;
    sites?: SiteOption[];
    categories?: CategoryOption[];
    sources?: SourceOption[];
    recentRuns?: AutoPostRunData[];
    config?: AutoPostConfigData | null;
  }) => {
    setCapabilities(data.capabilities ?? null);
    setSites(data.sites || []);
    setCategories(data.categories || []);
    setSources(data.sources || []);
    setRuns(data.recentRuns || []);

    const cfg = data.config ?? null;
    if (cfg) {
      setEnabled(cfg.enabled);
      setSchedules(cfg.schedules?.length > 0 ? cfg.schedules : ["08:00"]);
      setPostsPerRun(cfg.postsPerRun || 1);
      setWordpressSiteId(cfg.wordpressSiteId || data.sites?.[0]?.id || "");
      setDefaultCategoryId(cfg.defaultCategoryId || "");
      setSelectedSourceIds(cfg.sourceIds || []);
      setPublishStatus(cfg.publishStatus === "draft" ? "draft" : "publish");
      setIgnoreLowRelevance(cfg.ignoreLowRelevance ?? true);
      setLastRunAt(cfg.lastRunAt || null);
    } else {
      const defaultSite = (data.sites || []).find((s: SiteOption) => s.isDefault) || data.sites?.[0];
      if (defaultSite) setWordpressSiteId(defaultSite.id);
    }
  };

  const loadState = async () => {
    try {
      const res = await fetch("/api/auto-post/config");
      if (!res.ok) throw new Error("Erro ao carregar configurações de autopostagem.");
      const data = await res.json();
      applyStateData(data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao carregar autopostagem.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/auto-post/config");
        if (!res.ok) throw new Error("Erro ao carregar configurações de autopostagem.");
        const data = await res.json();
        if (active) {
          applyStateData(data);
        }
      } catch (err) {
        if (active) {
          setErrorMessage(err instanceof Error ? err.message : "Erro ao carregar autopostagem.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleAddSchedule = () => {
    if (!capabilities) return;
    if (schedules.length >= capabilities.maxSchedulesPerDay) {
      setErrorMessage(`Seu plano permite até ${capabilities.maxSchedulesPerDay} horário(s) por dia.`);
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(newTimeSlot)) {
      setErrorMessage("Informe um horário válido no formato HH:MM.");
      return;
    }
    if (schedules.includes(newTimeSlot)) {
      setErrorMessage("Este horário já está na lista.");
      return;
    }
    setErrorMessage(null);
    setSchedules((prev) => [...prev, newTimeSlot].sort());
  };

  const handleRemoveSchedule = (slot: string) => {
    setSchedules((prev) => prev.filter((s) => s !== slot));
  };

  const toggleSource = (sourceId: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/auto-post/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          schedules,
          postsPerRun,
          timezone: "America/Sao_Paulo",
          wordpressSiteId: wordpressSiteId || null,
          defaultCategoryId: defaultCategoryId || null,
          sourceIds: selectedSourceIds,
          publishStatus,
          ignoreLowRelevance,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar configuração.");

      setSuccessMessage("Configurações de autopostagem salvas com sucesso!");
      await loadState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunNow = async () => {
    setIsRunningNow(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/auto-post/run-now", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao executar teste de autopostagem.");

      setSuccessMessage(
        `Execução concluída: ${data.publishedCount ?? 0} matéria(s) publicada(s) com sucesso.`
      );
      await loadState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao executar teste.");
    } finally {
      setIsRunningNow(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const filteredCategories = categories.filter(
    (c) => !wordpressSiteId || !c.wordpressSiteId || c.wordpressSiteId === wordpressSiteId
  );

  const estimatedDailyPosts = schedules.length * postsPerRun;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Autopostagem Automática RSS"
        description="Configure horários diários para o sistema ler seus feeds RSS, gerar matérias com IA e publicar automaticamente no WordPress."
        icon={<Bot className="w-5 h-5 text-primary" />}
        badge={
          <Link
            href="/publishing"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
          >
            <Layers className="w-3.5 h-3.5" /> Central de Publicação
          </Link>
        }
        actions={
          capabilities?.enabled ? (
            <Button
              variant="outline"
              size="md"
              onClick={handleRunNow}
              isLoading={isRunningNow}
              leadingIcon={<Play className="w-4 h-4 text-primary" />}
            >
              Executar Teste Agora
            </Button>
          ) : undefined
        }
      />

      {errorMessage && (
        <Alert variant="destructive" onClose={() => setErrorMessage(null)}>
          {errorMessage}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" onClose={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      {/* Paywall if plan doesn't include AutoPost */}
      {!capabilities?.enabled ? (
        <Card className="p-8 text-center space-y-5 border-amber-500/30 bg-amber-500/5">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-500/25">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="font-heading text-xl font-bold text-foreground">
              Autopostagem Automática disponível em planos superiores
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Seu plano atual (<strong>{capabilities?.planName || "Gratuito"}</strong>) não inclui autopostagem automática. Faça upgrade para agendar até <strong>5 horários/dia</strong> com até <strong>5 posts por execução</strong> (até 25 postagens/dia no piloto automático).
            </p>
          </div>
          <Link href="/settings/billing/upgrade" className="inline-block">
            <Button variant="gradient" size="lg" trailingIcon={<ArrowRight className="w-4 h-4" />}>
              Ver Planos com Autopostagem
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Configuration Form (2 cols) */}
          <form onSubmit={handleSave} className="lg:col-span-2 space-y-6">
            <Card className="p-5 sm:p-6 space-y-5">
              <CardHeader className="p-0 flex flex-row items-center justify-between border-b border-border pb-4">
                <div>
                  <CardTitle className="text-base font-bold text-foreground">
                    Configuração de Horários e Volume
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Plano <strong>{capabilities.planName}</strong>: até{" "}
                    <strong>{capabilities.maxSchedulesPerDay} horário(s)/dia</strong> ×{" "}
                    <strong>{capabilities.maxPostsPerRun} post(s)/execução</strong> (máx.{" "}
                    {capabilities.maxTotalPerDay}/dia)
                  </CardDescription>
                </div>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="accent-primary h-4 w-4 rounded"
                  />
                  <Badge variant={enabled ? "success" : "secondary"} size="sm">
                    {enabled ? "Ativa" : "Pausada"}
                  </Badge>
                </label>
              </CardHeader>

              <CardContent className="p-0 space-y-5">
                {/* Horários Diários */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-primary" />
                      Horários de Autopostagem ({schedules.length}/{capabilities.maxSchedulesPerDay}) — Horário de Brasília
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {schedules.map((slot) => (
                      <div
                        key={slot}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/25 text-sm font-mono font-bold text-primary"
                      >
                        <span>{slot}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSchedule(slot)}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          aria-label={`Remover horário ${slot}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {schedules.length === 0 && (
                      <span className="text-xs text-muted-foreground italic">
                        Nenhum horário adicionado ainda.
                      </span>
                    )}
                  </div>

                  {schedules.length < capabilities.maxSchedulesPerDay && (
                    <div className="flex items-center gap-2 max-w-xs">
                      <Input
                        type="time"
                        value={newTimeSlot}
                        onChange={(e) => setNewTimeSlot(e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddSchedule}
                        leadingIcon={<Plus className="w-4 h-4" />}
                      >
                        Adicionar
                      </Button>
                    </div>
                  )}
                </div>

                {/* Posts por execução */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                  <FormField
                    label={`Posts por Autopostagem (1 a ${capabilities.maxPostsPerRun})`}
                    required
                  >
                    <Select
                      value={String(postsPerRun)}
                      onChange={(e) => setPostsPerRun(parseInt(e.target.value, 10) || 1)}
                    >
                      {Array.from({ length: capabilities.maxPostsPerRun }, (_, idx) => idx + 1).map(
                        (num) => (
                          <option key={num} value={num}>
                            {num} {num === 1 ? "post por horário" : "posts por horário"}
                          </option>
                        )
                      )}
                    </Select>
                  </FormField>

                  <FormField label="Status ao Enviar para o WordPress">
                    <Select
                      value={publishStatus}
                      onChange={(e) =>
                        setPublishStatus(e.target.value === "draft" ? "draft" : "publish")
                      }
                    >
                      <option value="publish">Publicar imediatamente no site</option>
                      <option value="draft">Salvar como Rascunho no WordPress</option>
                    </Select>
                  </FormField>
                </div>

                <div className="p-3.5 rounded-xl bg-surface-muted/50 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Volume estimado:{" "}
                    <strong className="text-foreground">
                      até {estimatedDailyPosts} postagem(ns)/dia
                    </strong>{" "}
                    ({schedules.length} horário(s) × {postsPerRun} post(s))
                  </span>
                  {capabilities.maxDailyArticles > 0 &&
                    estimatedDailyPosts > capabilities.maxDailyArticles && (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Limitado pela cota diária do plano ({capabilities.maxDailyArticles}/dia)
                      </span>
                    )}
                </div>

                {/* Destino WordPress e Categoria Fallback */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                  <FormField label="Site WordPress Destino" required>
                    <Select
                      value={wordpressSiteId}
                      onChange={(e) => {
                        setWordpressSiteId(e.target.value);
                        setDefaultCategoryId("");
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

                  <FormField
                    label="Categoria Fallback (Obrigatória)"
                    description="Usada quando a IA não sugerir uma categoria específica."
                    required
                  >
                    <Select
                      value={defaultCategoryId}
                      onChange={(e) => setDefaultCategoryId(e.target.value)}
                    >
                      <option value="">-- Selecione uma Categoria --</option>
                      {filteredCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>

                {/* Feeds RSS */}
                <div className="space-y-2.5 pt-2 border-t border-border">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <Rss className="w-4 h-4 text-amber-500" />
                      Fontes RSS para Autopostagem
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      {selectedSourceIds.length === 0
                        ? "Todos os feeds ativos (intercalados)"
                        : `${selectedSourceIds.length} feed(s) selecionado(s)`}
                    </span>
                  </div>

                  {sources.length === 0 ? (
                    <Alert variant="warning">
                      Nenhum feed RSS ativo encontrado. Cadastre em{" "}
                      <Link href="/settings/sources" className="underline font-bold">
                        Configurações &gt; Fontes RSS
                      </Link>
                      .
                    </Alert>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {sources.map((src) => {
                        const checked = selectedSourceIds.includes(src.id);
                        return (
                          <label
                            key={src.id}
                            className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                              checked
                                ? "bg-primary/5 border-primary/40 text-foreground"
                                : "bg-surface-muted/40 border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSource(src.id)}
                              className="accent-primary h-3.5 w-3.5 rounded shrink-0"
                            />
                            <span className="truncate font-medium">{src.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Relevância IA */}
                <div className="pt-2 border-t border-border">
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={ignoreLowRelevance}
                      onChange={(e) => setIgnoreLowRelevance(e.target.checked)}
                      className="accent-primary h-4 w-4 rounded mt-0.5"
                    />
                    <span className="space-y-0.5">
                      <strong className="text-foreground block">
                        Pular notícias com relevância baixa pela IA (Score &lt; 6)
                      </strong>
                      <span className="text-muted-foreground block">
                        Recomendado: quando uma notícia do RSS não se encaixar no nicho do portal, o sistema descarta e tenta a próxima notícia do feed.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-muted-foreground">
                    {lastRunAt
                      ? `Última execução: ${new Date(lastRunAt).toLocaleString("pt-BR", {
                          timeZone: "America/Sao_Paulo",
                        })}`
                      : "Nenhuma execução registrada ainda."}
                  </span>
                  <Button
                    type="submit"
                    variant="gradient"
                    size="md"
                    isLoading={isSaving}
                    leadingIcon={<Save className="w-4 h-4" />}
                  >
                    Salvar Configurações
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          {/* Summary & Tips Column */}
          <div className="space-y-6">
            <Card className="p-5 space-y-4">
              <CardHeader className="p-0 border-b border-border pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                  <Globe className="w-4 h-4 text-primary" />
                  Como funciona a Autopostagem
                </CardTitle>
              </CardHeader>
              <ul className="space-y-2.5 text-xs text-muted-foreground leading-relaxed">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                  <span>
                    Em cada horário configurado, o sistema lê os feeds RSS e pega os <strong>primeiros itens novos</strong> (deduplicados).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                  <span>
                    Cada notícia passa pelo scraping, reescrita com IA, estratégia de imagem configurada e publicação direta no WordPress.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                  <span>
                    Todas as matérias geradas ficam visíveis em{" "}
                    <Link href="/articles?status=PUBLISHED" className="text-primary underline font-semibold">
                      Postagens Publicadas
                    </Link>{" "}
                    com selo <strong>Autopostagem</strong> e podem ser editadas e atualizadas a qualquer momento.
                  </span>
                </li>
              </ul>
            </Card>
          </div>
        </div>
      )}

      {/* Execution History */}
      {capabilities?.enabled && (
        <Card className="p-5 sm:p-6 space-y-4">
          <CardHeader className="p-0 border-b border-border pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
              <History className="w-4 h-4 text-primary" />
              Histórico de Execuções Recentes
            </CardTitle>
            <Badge variant="outline" size="sm">
              {runs.length} registro(s)
            </Badge>
          </CardHeader>

          {runs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">
              Nenhuma execução de autopostagem registrada ainda. Clique em &ldquo;Executar Teste Agora&rdquo; para validar sua configuração.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground uppercase text-[10px]">
                    <th className="py-2 pr-3">Data / Horário</th>
                    <th className="py-2 pr-3">Origem</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Coletadas</th>
                    <th className="py-2 pr-3">Publicadas</th>
                    <th className="py-2 pr-3">Puladas / Falhas</th>
                    <th className="py-2">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {runs.map((run) => (
                    <tr key={run.id} className="hover:bg-surface-muted/40">
                      <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                        {run.runDate} ·{" "}
                        {run.slotTime.startsWith("MANUAL-") ? "Teste Manual" : run.slotTime}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" size="sm">
                          {run.triggerType === "CRON" ? "Automático" : "Manual"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant={
                            run.status === "COMPLETED"
                              ? "success"
                              : run.status === "PARTIAL"
                              ? "warning"
                              : run.status === "FAILED"
                              ? "danger"
                              : "secondary"
                          }
                          size="sm"
                        >
                          {run.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">{run.collectedCount}</td>
                      <td className="py-2.5 pr-3 font-bold text-emerald-600 dark:text-emerald-400">
                        {run.publishedCount}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {run.skippedCount} / {run.failedCount}
                      </td>
                      <td className="py-2.5 max-w-xs">
                        {run.publishedArticleIds.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-1">
                            {run.publishedArticleIds.map((artId, i) => (
                              <Link
                                key={artId}
                                href={`/articles/${artId}`}
                                className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline font-medium"
                              >
                                Post #{i + 1}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </Link>
                            ))}
                          </div>
                        )}
                        {run.errorSummary && (
                          <p className="text-[11px] text-rose-500 line-clamp-2">
                            {run.errorSummary}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

