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
  PauseCircle,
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
  name: string;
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
  configId: string;
  config?: { id: string; name: string } | null;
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

interface AutoPostApiResponse {
  capabilities?: Capabilities | null;
  configs?: AutoPostConfigData[];
  config?: AutoPostConfigData | null;
  sites?: SiteOption[];
  categories?: CategoryOption[];
  sources?: SourceOption[];
  recentRuns?: AutoPostRunData[];
}

export function AutoPostManager() {
  const [isLoading, setIsLoading] = useState(true);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [configs, setConfigs] = useState<AutoPostConfigData[]>([]);
  const [selectedConfigId, setSelectedConfigId] = useState<string | "NEW">("NEW");
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [sources, setSources] = useState<SourceOption[]>([]);
  const [runs, setRuns] = useState<AutoPostRunData[]>([]);

  // Form state
  const [name, setName] = useState("");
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
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isRunningNow, setIsRunningNow] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const populateFormFromConfig = (cfg: AutoPostConfigData, availableSites: SiteOption[]) => {
    setSelectedConfigId(cfg.id);
    setName(cfg.name || "Autopostagem Padrão");
    setEnabled(cfg.enabled);
    setSchedules(cfg.schedules?.length > 0 ? cfg.schedules : []);
    setPostsPerRun(cfg.postsPerRun || 1);
    setWordpressSiteId(cfg.wordpressSiteId || availableSites[0]?.id || "");
    setDefaultCategoryId(cfg.defaultCategoryId || "");
    setSelectedSourceIds(cfg.sourceIds || []);
    setPublishStatus(cfg.publishStatus === "draft" ? "draft" : "publish");
    setIgnoreLowRelevance(cfg.ignoreLowRelevance ?? true);
    setLastRunAt(cfg.lastRunAt || null);
    setConfirmDelete(false);
  };

  const resetFormForNew = (availableSites: SiteOption[]) => {
    const defaultSite = availableSites.find((s) => s.isDefault) || availableSites[0];
    setSelectedConfigId("NEW");
    setName("");
    setEnabled(false);
    setSchedules(["08:00"]);
    setPostsPerRun(1);
    setWordpressSiteId(defaultSite?.id || "");
    setDefaultCategoryId("");
    setSelectedSourceIds([]);
    setPublishStatus("publish");
    setIgnoreLowRelevance(true);
    setLastRunAt(null);
    setConfirmDelete(false);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const applyStateData = (data: AutoPostApiResponse, preferConfigId?: string | "NEW") => {
    const availableSites = data.sites || [];
    const loadedConfigs: AutoPostConfigData[] =
      Array.isArray(data.configs)
        ? data.configs
        : data.config
        ? [data.config]
        : [];

    setCapabilities(data.capabilities ?? null);
    setConfigs(loadedConfigs);
    setSites(availableSites);
    setCategories(data.categories || []);
    setSources(data.sources || []);
    setRuns(data.recentRuns || []);

    if (preferConfigId === "NEW") {
      resetFormForNew(availableSites);
      return;
    }

    const targetId = preferConfigId || (selectedConfigId !== "NEW" ? selectedConfigId : undefined);
    const matched = targetId ? loadedConfigs.find((c) => c.id === targetId) : undefined;
    const cfgToSelect = matched || loadedConfigs[0] || null;

    if (cfgToSelect) {
      populateFormFromConfig(cfgToSelect, availableSites);
    } else {
      resetFormForNew(availableSites);
    }
  };

  const loadState = async (preferConfigId?: string | "NEW") => {
    try {
      const res = await fetch("/api/auto-post/config");
      if (!res.ok) throw new Error("Erro ao carregar configurações de autopostagem.");
      const data = (await res.json()) as AutoPostApiResponse;
      applyStateData(data, preferConfigId);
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
        const data = (await res.json()) as AutoPostApiResponse;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectConfig = (cfg: AutoPostConfigData) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    populateFormFromConfig(cfg, sites);
  };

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
      const isNew = selectedConfigId === "NEW";
      const payload = {
        id: isNew ? undefined : selectedConfigId,
        name: name.trim() || "Autopostagem Padrão",
        enabled,
        schedules,
        postsPerRun,
        timezone: "America/Sao_Paulo",
        wordpressSiteId: wordpressSiteId || null,
        defaultCategoryId: defaultCategoryId || null,
        sourceIds: selectedSourceIds,
        publishStatus,
        ignoreLowRelevance,
      };

      const url = isNew ? "/api/auto-post/config" : `/api/auto-post/config/${selectedConfigId}`;
      const method = isNew ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao salvar configuração.");

      const savedId = data.config?.id as string | undefined;
      setSuccessMessage(
        isNew
          ? "Nova automação criada e salva com sucesso!"
          : "Configurações da automação atualizadas com sucesso!"
      );
      await loadState(savedId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (selectedConfigId === "NEW") return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch(`/api/auto-post/config/${selectedConfigId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao excluir automação.");

      setConfirmDelete(false);
      setSuccessMessage("Automação excluída com sucesso.");
      setSelectedConfigId("NEW");
      await loadState();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao excluir.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRunNow = async () => {
    if (selectedConfigId === "NEW") {
      setErrorMessage("Salve a automação antes de executar um teste manual.");
      return;
    }
    setIsRunningNow(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/auto-post/run-now", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configId: selectedConfigId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao executar teste de autopostagem.");

      setSuccessMessage(
        `Execução concluída: ${data.publishedCount ?? 0} matéria(s) publicada(s) com sucesso.`
      );
      await loadState(selectedConfigId);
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
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  const filteredCategories = categories.filter(
    (c) => !wordpressSiteId || !c.wordpressSiteId || c.wordpressSiteId === wordpressSiteId
  );

  const estimatedDailyPosts = schedules.length * postsPerRun;
  const activeConfigs = configs.filter((c) => c.enabled);
  const usedSchedulesActive = activeConfigs.reduce((acc, c) => acc + c.schedules.length, 0);
  const usedDailyPostsActive = activeConfigs.reduce(
    (acc, c) => acc + c.schedules.length * c.postsPerRun,
    0
  );

  const siteNameById = new Map(sites.map((s) => [s.id, s.name]));
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Autopostagem Automática RSS"
        description="Crie uma ou mais rotinas para diferentes sites, categorias e feeds RSS com publicação automática programada no WordPress."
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
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => resetFormForNew(sites)}
                leadingIcon={<Plus className="w-4 h-4 text-primary" />}
              >
                Nova Automação
              </Button>
              <Button
                variant="outline"
                size="md"
                onClick={handleRunNow}
                isLoading={isRunningNow}
                disabled={selectedConfigId === "NEW"}
                leadingIcon={<Play className="w-4 h-4 text-primary" />}
              >
                Executar Teste Agora
              </Button>
            </div>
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
        <div className="space-y-6">
          {/* Saved Automations Strip */}
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                <Bot className="w-4 h-4 text-primary" />
                <span>Suas Automações Salvas ({configs.length})</span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                Horários ativos no workspace:{" "}
                <strong className="text-foreground">
                  {usedSchedulesActive} / {capabilities.maxSchedulesPerDay}
                </strong>{" "}
                · Capacidade ativa:{" "}
                <strong className="text-foreground">
                  {usedDailyPostsActive} / {capabilities.maxTotalPerDay} posts/dia
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {configs.map((cfg) => {
                const isSelected = selectedConfigId === cfg.id;
                const siteLabel = (cfg.wordpressSiteId && siteNameById.get(cfg.wordpressSiteId)) || "Sem site";
                const catLabel =
                  (cfg.defaultCategoryId && categoryNameById.get(cfg.defaultCategoryId)) || "Sem categoria";

                return (
                  <button
                    key={cfg.id}
                    type="button"
                    onClick={() => handleSelectConfig(cfg)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? "bg-primary/5 border-primary ring-1 ring-primary/25 shadow-xs"
                        : "bg-surface border-border hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-foreground truncate">
                        {cfg.name || "Autopostagem Padrão"}
                      </span>
                      <Badge variant={cfg.enabled ? "success" : "warning"} size="sm">
                        {cfg.enabled ? "Ativa" : "Pausada"}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {siteLabel} · {catLabel}
                    </p>
                    <p className="text-[11px] font-mono text-foreground/80">
                      {cfg.schedules.length} horário(s) × {cfg.postsPerRun} post(s)
                      {cfg.schedules.length > 0 ? ` (${cfg.schedules.join(", ")})` : ""}
                    </p>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => resetFormForNew(sites)}
                className={`p-3.5 rounded-xl border-2 border-dashed text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 min-h-[92px] ${
                  selectedConfigId === "NEW"
                    ? "bg-primary/5 border-primary text-primary"
                    : "bg-surface-muted/30 border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <Plus className="w-5 h-5" />
                <span className="text-xs font-bold">+ Nova Automação</span>
                <span className="text-[10px]">Outro site, categoria ou feed RSS</span>
              </button>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Configuration Form (2 cols) */}
            <form onSubmit={handleSave} className="lg:col-span-2 space-y-6">
              <Card className="p-5 sm:p-6 space-y-5">
                <CardHeader className="p-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
                  <div>
                    <CardTitle className="text-base font-bold text-foreground">
                      {selectedConfigId === "NEW"
                        ? "Nova Automação de Autopostagem"
                        : `Editando: ${name || "Autopostagem"}`}
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      Plano <strong>{capabilities.planName}</strong>: até{" "}
                      <strong>{capabilities.maxSchedulesPerDay} horário(s)/dia</strong> ativos e{" "}
                      <strong>{capabilities.maxPostsPerRun} post(s)/execução</strong> (máx.{" "}
                      {capabilities.maxTotalPerDay}/dia)
                    </CardDescription>
                  </div>

                  <label
                    className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border cursor-pointer select-none transition-colors shrink-0 ${
                      enabled
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="accent-primary h-4 w-4 rounded"
                    />
                    <Badge variant={enabled ? "success" : "warning"} size="sm">
                      {enabled ? "Ativa" : "Pausada"}
                    </Badge>
                  </label>
                </CardHeader>

                {/* Prominent alert when paused */}
                {!enabled && (
                  <Alert variant="warning" title="Autopostagem Pausada — Não será executada">
                    <div className="flex items-start gap-2 text-xs leading-relaxed">
                      <PauseCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                      <span>
                        Esta automação está <strong>desativada</strong>. Nenhum horário configurado abaixo será executado automaticamente até você marcar a opção{" "}
                        <strong>Ativa</strong> acima e clicar em <strong>Salvar Configurações</strong>.
                      </span>
                    </div>
                  </Alert>
                )}

                <CardContent className="p-0 space-y-5">
                  {/* Nome da Automação */}
                  <FormField
                    label="Nome da Automação"
                    description="Identifique facilmente esta rotina (ex: Site A — Humor, Site B — Notícias)."
                    required
                  >
                    <Input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Site A — Humor"
                      maxLength={80}
                      required
                    />
                  </FormField>

                  {/* Horários Diários */}
                  <div className="space-y-3 pt-2 border-t border-border">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-primary" />
                        Horários desta Automação ({schedules.length}/{capabilities.maxSchedulesPerDay}) — Horário de Brasília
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
                      Volume estimado desta rotina:{" "}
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
                        Fontes RSS para esta Automação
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
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-muted-foreground">
                        {lastRunAt
                          ? `Última execução: ${new Date(lastRunAt).toLocaleString("pt-BR", {
                              timeZone: "America/Sao_Paulo",
                            })}`
                          : "Nenhuma execução registrada ainda."}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedConfigId !== "NEW" && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="md"
                          onClick={handleDelete}
                          isLoading={isDeleting}
                          className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                          leadingIcon={<Trash2 className="w-4 h-4" />}
                        >
                          {confirmDelete ? "Confirmar Exclusão?" : "Excluir Automação"}
                        </Button>
                      )}

                      <Button
                        type="submit"
                        variant="gradient"
                        size="md"
                        isLoading={isSaving}
                        leadingIcon={<Save className="w-4 h-4" />}
                      >
                        {selectedConfigId === "NEW"
                          ? "Criar Automação"
                          : "Salvar Configurações"}
                      </Button>
                    </div>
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
                      Você pode criar <strong>múltiplas rotinas</strong> (ex.: Site A + Humor + RSS 1 e Site B + Notícias + RSS 2).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                    <span>
                      A soma de horários e posts das rotinas <strong>ativas</strong> respeita o limite total do seu plano.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                    <span>
                      Em cada horário, o sistema lê os feeds RSS selecionados, gera a matéria com IA e publica no WordPress.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
                    <span>
                      Todas as matérias geradas ficam visíveis em{" "}
                      <Link href="/articles?status=PUBLISHED" className="text-primary underline font-semibold">
                        Postagens Publicadas
                      </Link>{" "}
                      com selo <strong>Autopostagem</strong>.
                    </span>
                  </li>
                </ul>
              </Card>
            </div>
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
              Nenhuma execução de autopostagem registrada ainda. Salve uma automação e clique em &ldquo;Executar Teste Agora&rdquo; para validar sua configuração.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground uppercase text-[10px]">
                    <th className="py-2 pr-3">Automação</th>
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
                      <td className="py-2.5 pr-3 font-semibold text-foreground whitespace-nowrap">
                        {run.config?.name || "Autopostagem"}
                      </td>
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
