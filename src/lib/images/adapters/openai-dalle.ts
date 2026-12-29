import OpenAI from "openai";
import { ImageAspectRatio, ImageGeneratorProvider } from "../types";

export class OpenAiDalleAdapter implements ImageGeneratorProvider {
  name = "OpenAI (GPT Image / DALL-E)";
  defaultModel = "gpt-image-2.6-flare";
  private client: OpenAI;

  constructor(apiKey: string, baseUrl?: string) {
    this.client = new OpenAI({
      apiKey,
      baseURL: baseUrl || undefined,
      timeout: 60000,
    });
  }

  async generateImage(
    prompt: string,
    options?: { model?: string; aspectRatio?: ImageAspectRatio }
  ): Promise<{ imageUrl: string; model: string }> {
    const model = (options?.model || this.defaultModel).trim();
    const isGptImage = /^(?:gpt-image-|chatgpt-image-)/i.test(model);
    const isDalle2 = /^dall-e-2$/i.test(model);

    let response;
    if (isGptImage) {
      // GPT Image family returns b64_json natively and rejects `response_format`
      const size = options?.aspectRatio === "1:1" ? "1024x1024" : "1536x1024";
      response = await this.client.images.generate({
        model,
        prompt,
        n: 1,
        size,
        quality: "auto",
        output_format: "webp",
        output_compression: 82,
      });
    } else if (isDalle2) {
      response = await this.client.images.generate({
        model,
        prompt,
        n: 1,
        size: "1024x1024",
        response_format: "b64_json",
      });
    } else {
      // dall-e-3 and legacy compatible models
      const size = options?.aspectRatio === "1:1" ? "1024x1024" : "1792x1024";
      response = await this.client.images.generate({
        model,
        prompt,
        n: 1,
        size,
        quality: "standard",
        response_format: "b64_json",
      });
    }

    const returnedMime = isGptImage ? "image/webp" : "image/png";
    const b64 = response.data?.[0]?.b64_json;
    if (b64) {
      return {
        imageUrl: `data:${returnedMime};base64,${b64}`,
        model,
      };
    }

    const url = response.data?.[0]?.url;
    if (url) {
      // Download and convert to Data URI
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        throw new Error(`Falha ao baixar imagem gerada pela OpenAI: HTTP ${res.status}`);
      }
      const buffer = await res.arrayBuffer();
      const base64Data = Buffer.from(buffer).toString("base64");
      const contentType = res.headers.get("content-type")?.split(";")[0]?.trim() || returnedMime;
      return {
        imageUrl: `data:${contentType};base64,${base64Data}`,
        model,
      };
    }

    throw new Error("A API de imagens da OpenAI não retornou nenhuma imagem.");
  }
}
