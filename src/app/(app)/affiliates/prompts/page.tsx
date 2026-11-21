import { PromptTemplateManager } from "@/components/affiliate/prompt-template-manager";

export const metadata = {
  title: "Templates de Prompt de Afiliados | News Curator",
  description: "Gerencie e personalize os templates de inteligência artificial para artigos comerciais de afiliados.",
};

export default function AffiliatePromptsPage() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
      <PromptTemplateManager />
    </div>
  );
}
