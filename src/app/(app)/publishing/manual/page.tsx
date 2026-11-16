import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, ArrowRight } from "lucide-react";
import { auth } from "@/auth";
import { BillingService, PUBLISHING_FEATURES } from "@/lib/billing";
import { ManualArticleCreator } from "@/components/publishing/manual-article-creator";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function ManualPublishingPage() {
  const session = await auth();
  const workspaceId = session?.user?.workspaceId || session?.workspaceId;
  if (!session?.user || !workspaceId) {
    redirect("/login");
  }

  let hasManualCreation = false;
  let hasMediaLinkTranscription = false;
  let hasAudioTranscription = false;

  try {
    [hasManualCreation, hasMediaLinkTranscription, hasAudioTranscription] =
      await Promise.all([
        BillingService.hasFeature(
          workspaceId,
          PUBLISHING_FEATURES.MANUAL_CREATION
        ),
        BillingService.hasFeature(
          workspaceId,
          PUBLISHING_FEATURES.MEDIA_LINK_TRANSCRIPTION
        ),
        BillingService.hasFeature(
          workspaceId,
          PUBLISHING_FEATURES.AUDIO_TRANSCRIPTION
        ),
      ]);
  } catch {
    hasManualCreation = false;
    hasMediaLinkTranscription = false;
    hasAudioTranscription = false;
  }

  if (!hasManualCreation) {
    return (
      <div className="px-4 pt-16 pb-12 sm:p-8 max-w-xl mx-auto text-center space-y-4 my-12">
        <Card className="p-8 space-y-4 text-center">
          <div className="w-12 h-12 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mx-auto border border-amber-500/20">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-xl font-bold text-foreground">
            Recurso Exclusivo de Planos Habilitados
          </h2>
          <p className="font-sans text-xs text-muted-foreground leading-relaxed">
            A criação manual de matérias e pautas (texto, YouTube/Instagram e áudio MP3) não está liberada no seu plano atual. Faça upgrade para desbloquear.
          </p>
          <div className="pt-2">
            <Link href="/settings/billing/upgrade">
              <Button
                variant="gradient"
                trailingIcon={<ArrowRight className="w-4 h-4" />}
              >
                Ver Planos Disponíveis
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="px-4 pt-16 pb-28 sm:p-6 lg:pt-8 lg:pb-12 max-w-7xl mx-auto">
      <ManualArticleCreator
        allowMediaLinks={hasMediaLinkTranscription}
        allowAudioUpload={hasAudioTranscription}
      />
    </div>
  );
}
