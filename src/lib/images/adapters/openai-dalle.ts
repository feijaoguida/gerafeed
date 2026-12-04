import OpenAI from "openai";
import { ImageAspectRatio, ImageGeneratorProvider } from "../types";

export class OpenAiDalleAdapter implements ImageGeneratorProvider {
  name = "OpenAI DALL-E";
  defaultModel = "dall-e-3";
  private client: OpenAI;

  constructor(apiKey: string, baseUrl?: string) {
    this.client = new OpenAI({
      apiKey,
      baseURL: baseUrl || undefined,
      timeout: 45000,
    });
  }

  async generateImage(
    prompt: string,
    options?: { model?: string; aspectRatio?: ImageAspectRatio }
  ): Promise<{ imageUrl: string; model: string }> {
    const model = options?.model || this.defaultModel;
    const size = options?.aspectRatio === "1:1" ? "1024x1024" : "1792x1024";

    const response = await this.client.images.generate({
      model,
      prompt,
      n: 1,
      size,
      quality: "standard",
      response_format: "b64_json",
    });

    const b64 = response.data?.[0]?.b64_json;
    if (b64) {
      return {
        imageUrl: `data:image/png;base64,${b64}`,
        model,
      };
    }

    const url = response.data?.[0]?.url;
    if (url) {
      // Download and convert to Data URI
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        throw new Error(`Falha ao baixar imagem gerada pelo DALL-E: HTTP ${res.status}`);
      }
      const buffer = await res.arrayBuffer();
      const base64Data = Buffer.from(buffer).toString("base64");
      return {
        imageUrl: `data:image/png;base64,${base64Data}`,
        model,
      };
    }

    throw new Error("A API do OpenAI DALL-E não retornou nenhuma imagem.");
  }
}
