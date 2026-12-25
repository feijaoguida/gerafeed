"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, Clock, X, Lock, CheckCircle2, ArrowRight } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/design-system/form-field";

interface ScheduleArticleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (scheduledAtIso: string) => Promise<void>;
  initialScheduledAt?: string | null;
  isSubmitting?: boolean;
  canSchedule?: boolean;
  articleTitle?: string;
}

function toLocalDateAndTime(date: Date): { dateStr: string; timeStr: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const timeStr = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return { dateStr, timeStr };
}

function getInitialDateTimeParts(initialScheduledAt?: string | null): { dateStr: string; timeStr: string } {
  const defaultTarget = initialScheduledAt
    ? new Date(initialScheduledAt)
    : new Date(Date.now() + 60 * 60 * 1000);
  const safeTarget = Number.isNaN(defaultTarget.getTime())
    ? new Date(Date.now() + 60 * 60 * 1000)
    : defaultTarget;
  return toLocalDateAndTime(safeTarget);
}

export function ScheduleArticleModal({
  isOpen,
  onClose,
  onConfirm,
  initialScheduledAt,
  isSubmitting = false,
  canSchedule = true,
  articleTitle,
}: ScheduleArticleModalProps) {
  const [dateStr, setDateStr] = useState(() => getInitialDateTimeParts(initialScheduledAt).dateStr);
  const [timeStr, setTimeStr] = useState(() => getInitialDateTimeParts(initialScheduledAt).timeStr);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const applyPreset = (preset: "1h" | "today18" | "tomorrow09") => {
    setLocalError(null);
    const now = new Date();
    let target = new Date(now);
    if (preset === "1h") {
      target = new Date(now.getTime() + 60 * 60 * 1000);
      target.setSeconds(0, 0);
    } else if (preset === "today18") {
      target.setHours(18, 0, 0, 0);
      if (target.getTime() <= now.getTime() + 60_000) {
        target.setDate(target.getDate() + 1);
      }
    } else if (preset === "tomorrow09") {
      target.setDate(target.getDate() + 1);
      target.setHours(9, 0, 0, 0);
    }
    const parts = toLocalDateAndTime(target);
    setDateStr(parts.dateStr);
    setTimeStr(parts.timeStr);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!dateStr || !timeStr) {
      setLocalError("Selecione a data e o horário desejados.");
      return;
    }

    const composed = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(composed.getTime())) {
      setLocalError("Data ou horário inválido.");
      return;
    }

    if (composed.getTime() < Date.now() + 60_000) {
      setLocalError("Escolha um horário pelo menos 1 minuto no futuro.");
      return;
    }

    try {
      await onConfirm(composed.toISOString());
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Erro ao agendar postagem.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <Card className="w-full max-w-md bg-surface border-border shadow-2xl p-6 space-y-5">
        <CardHeader className="p-0 flex flex-row items-center justify-between border-b border-border pb-3">
          <CardTitle className="text-base font-bold flex items-center gap-2 text-foreground">
            <Calendar className="w-4 h-4 text-primary" />
            {initialScheduledAt ? "Reagendar Postagem" : "Agendar Postagem"}
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar modal">
            <X className="w-4 h-4" />
          </Button>
        </CardHeader>

        {!canSchedule ? (
          <CardContent className="p-0 space-y-4 text-center py-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-500/20">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-foreground">
                Agendamento exclusivo de planos superiores
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Faça upgrade do seu plano para agendar dia e hora das suas matérias com disparo automático confiável pelo GeraFeed.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={onClose}>
                Fechar
              </Button>
              <Link href="/settings/billing/upgrade">
                <Button variant="gradient" size="sm" trailingIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                  Ver Planos
                </Button>
              </Link>
            </div>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <CardContent className="p-0 space-y-4">
              {articleTitle && (
                <div className="p-3 rounded-xl bg-surface-muted/50 border border-border text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground line-clamp-2">{articleTitle}</span>
                </div>
              )}

              {localError && (
                <Alert variant="destructive" onClose={() => setLocalError(null)}>
                  {localError}
                </Alert>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField label="Data da Publicação" required>
                  <Input
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    required
                  />
                </FormField>

                <FormField label="Horário" required>
                  <Input
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    required
                  />
                </FormField>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground">Atalhos rápidos:</span>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => applyPreset("1h")}>
                    Daqui 1 hora
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => applyPreset("today18")}>
                    Hoje 18:00
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => applyPreset("tomorrow09")}>
                    Amanhã 09:00
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-muted-foreground bg-primary/5 border border-primary/15 rounded-lg px-3 py-2">
                <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>
                  Fuso horário: <strong className="text-foreground">Horário de Brasília (America/Sao_Paulo)</strong>. Você pode editar ou cancelar até o horário do disparo.
                </span>
              </div>
            </CardContent>

            <CardFooter className="p-0 pt-3 border-t border-border flex items-center justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="gradient"
                size="sm"
                isLoading={isSubmitting}
                leadingIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Confirmar Agendamento
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}

