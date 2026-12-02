import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";
import { LandingLayout } from "@/components/landing/landing-layout";
import { ContactSection } from "@/components/landing/contact-section";

const CANONICAL_URL = `${siteConfig.url}/contato`;

export const metadata: Metadata = {
  title: {
    absolute: "Contato e Atendimento | GeraFeed",
  },
  description: `Fale com a equipe do GeraFeed pelo WhatsApp ${siteConfig.contact.whatsapp.display} (${siteConfig.contact.whatsapp.handle}), e-mail ${siteConfig.contact.email} ou Instagram ${siteConfig.social.instagram.handle}.`,
  alternates: {
    canonical: CANONICAL_URL,
  },
  openGraph: {
    title: "Contato e Atendimento | GeraFeed",
    description: `Entre em contato com o GeraFeed via formulário de e-mail, WhatsApp ${siteConfig.contact.whatsapp.display} ou Instagram ${siteConfig.social.instagram.handle}.`,
    url: CANONICAL_URL,
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    type: "website",
    images: [
      {
        url: "/brand/logo-full.png",
        width: 1200,
        height: 630,
        alt: "Contato GeraFeed - Atendimento e Suporte",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contato e Atendimento | GeraFeed",
    description: `Fale com o GeraFeed pelo WhatsApp ${siteConfig.contact.whatsapp.display}, e-mail ${siteConfig.contact.email} ou formulário direto.`,
    images: ["/brand/logo-full.png"],
  },
};

export default function ContatoPage() {
  return (
    <LandingLayout>
      <ContactSection pagePath="/contato" headingAs="h1" className="py-16 sm:py-24" />
    </LandingLayout>
  );
}

