import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";
import { getPublicPlans } from "@/lib/public-plans";
import { DemonstracaoView } from "./demonstracao-view";

const CANONICAL_URL = `${siteConfig.url}/demonstracao`;

export const metadata: Metadata = {
  title: {
    absolute: "Demonstração e Telas do Sistema | Como Funciona o GeraFeed",
  },
  description:
    "Veja as telas reais do GeraFeed por dentro: curadoria RSS com IA, criação de matérias por YouTube/Instagram/MP3, editor visual, múltiplos sites WordPress e afiliados. Tire dúvidas e escolha seu plano.",
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: "Demonstração e Telas do Sistema | Como Funciona o GeraFeed",
    description:
      "Tour interativo pelas telas e funcionalidades do GeraFeed. Descubra como configurar em minutos, automatizar publicações no WordPress e escolher seu plano.",
    url: CANONICAL_URL,
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    type: "website",
    images: [
      {
        url: "/brand/logo-full.png",
        width: 1200,
        height: 630,
        alt: "Demonstração do GeraFeed - Telas e Funcionalidades",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Demonstração e Telas do Sistema | GeraFeed",
    description:
      "Conheça as telas do GeraFeed: criação multimídia, curadoria RSS, revisão humana e publicação 1-clique no WordPress.",
    images: ["/brand/logo-full.png"],
  },
};

export const revalidate = 3600;

export default async function DemonstracaoPage() {
  const plans = await getPublicPlans();

  return <DemonstracaoView plans={plans} />;
}

