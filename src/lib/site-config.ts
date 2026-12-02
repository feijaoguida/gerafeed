/**
 * Configuração central do site para SEO, identidade de marca e URLs canônicas.
 */
export const siteConfig = {
  name: "GeraFeed",
  tagline: "Conteúdo que flui. Inteligência que publica.",
  url: "https://www.gerafeed.com.br",
  defaultTitle: "GeraFeed - Conteúdo que flui. Inteligência que publica.",
  defaultDescription:
    "Curadoria inteligente de notícias RSS, reescrita assistida por IA e publicação automática no WordPress.",
  locale: "pt_BR",
  home: {
    title: "GeraFeed | Automação de Conteúdo com IA para WordPress",
    description:
      "Monitore feeds RSS, transforme pautas em artigos, revise com IA e publique em múltiplos sites WordPress. Automatize sua operação editorial com o GeraFeed.",
  },
  contact: {
    email: "contato@gerafeed.com.br",
    whatsapp: {
      display: "(62) 99268-7108",
      handle: "@rosewelttyguida",
      numberE164: "5562992687108",
      defaultMessage:
        "Olá! Vim pelo site do GeraFeed e gostaria de tirar uma dúvida.",
      url: "https://wa.me/5562992687108?text=Ol%C3%A1!%20Vim%20pelo%20site%20do%20GeraFeed%20e%20gostaria%20de%20tirar%20uma%20d%C3%BAvida.",
    },
  },
  social: {
    instagram: {
      url: "https://www.instagram.com/gerafeed.com.br/",
      handle: "@gerafeed.com.br",
    },
  },
} as const;

export function getWhatsAppUrl(message?: string): string {
  const text = message || siteConfig.contact.whatsapp.defaultMessage;
  return `https://wa.me/${siteConfig.contact.whatsapp.numberE164}?text=${encodeURIComponent(text)}`;
}

export type SiteConfig = typeof siteConfig;
