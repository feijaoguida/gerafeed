import { ImageAspectRatio, ImageGeneratorProvider } from "../types";

const MAX_POLLINATIONS_PROMPT_CHARS = 900;

function trimPollinationsPrompt(prompt: string): string {
  const normalized = prompt.replace(/\s+/g, " ").trim();
  if (normalized.length <= MAX_POLLINATIONS_PROMPT_CHARS) return normalized;
  const sliced = normalized.slice(0, MAX_POLLINATIONS_PROMPT_CHARS);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > MAX_POLLINATIONS_PROMPT_CHARS * 0.7 ? sliced.slice(0, lastSpace) : sliced).trim();
}

export class PollinationsFluxAdapter implements ImageGeneratorProvider {
  name = "Pollinations.ai";
  defaultModel = "flux";
  private baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl?.trim() || "https://image.pollinations.ai";
  }

  async generateImage(
    prompt: string,
    options?: { model?: string; aspectRatio?: ImageAspectRatio }
  ): Promise<{ imageUrl: string; model: string }> {
    const model = options?.model?.trim() || this.defaultModel;
    const aspectRatio: ImageAspectRatio = options?.aspectRatio || "16:9";
    const width = aspectRatio === "1:1" ? 1024 : 1280;
    const height = aspectRatio === "1:1" ? 1024 : 720;
    const safePrompt = trimPollinationsPrompt(prompt);
    const base = this.baseUrl.replace(/\/+$/, "");

    const url = `${base}/prompt/${encodeURIComponent(safePrompt)}?model=${encodeURIComponent(
      model
    )}&width=${width}&height=${height}&nologo=true`;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(90000), // 90s timeout
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      if (
        res.status === 402 ||
        res.status === 429 ||
        /FREE_LIMIT|free limit reached|rate limit/i.test(errText)
      ) {
        const retrySeconds = errText.match(/retry after\s+(\d+)\s*s/i)?.[1];
        const waitHint = retrySeconds
          ? ` Aguarde ${retrySeconds}s e tente novamente`
          : " Aguarde alguns segundos e tente novamente";
        throw new Error(
          `Limite gratuito de geração de imagens da Pollinations.ai atingido (sem limite disponível no momento).${waitHint}, ou configure outro provedor de imagens em Configurações > Inteligência Artificial > Imagens.`
        );
      }

      if (res.status >= 500) {
        throw new Error(
          `A Pollinations.ai está temporariamente indisponível para gerar imagens (HTTP ${res.status}). Aguarde alguns instantes e tente novamente.`
        );
      }

      throw new Error(
        `Não foi possível gerar a imagem na Pollinations.ai (HTTP ${res.status}). Tente novamente ou escolha outro provedor em Configurações > Inteligência Artificial > Imagens.`
      );
    }

    const contentType = res.headers.get("content-type") || "image/jpeg";
    const arrayBuffer = await res.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");

    return {
      imageUrl: `data:${contentType};base64,${base64}`,
      model,
    };
  }
}
