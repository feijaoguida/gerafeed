"use client";

import { siteConfig } from "@/lib/site-config";
import { trackEvent } from "@/lib/analytics";
import { WhatsAppIcon } from "@/components/icons/social-icons";

interface WhatsAppFloatProps {
  pagePath?: string;
}

export function WhatsAppFloat({ pagePath }: WhatsAppFloatProps) {
  return (
    <a
      href={siteConfig.contact.whatsapp.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar pelo WhatsApp com o GeraFeed"
      onClick={() =>
        trackEvent("cta_click", {
          cta_location: "whatsapp_float",
          ...(pagePath ? { page_path: pagePath } : {}),
        })
      }
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 sm:px-5 sm:py-3 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white font-semibold text-sm shadow-lg shadow-emerald-600/25 hover:shadow-xl hover:shadow-emerald-600/35 transition-all duration-200 hover:-translate-y-0.5"
    >
      <WhatsAppIcon className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline">WhatsApp</span>
    </a>
  );
}

