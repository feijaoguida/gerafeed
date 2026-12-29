import { ImageAspectRatio, ImageGeneratorProvider } from "../types";

export class GoogleImagenAdapter implements ImageGeneratorProvider {
  name = "Google Imagen";
  defaultModel = "imagen-4.0-generate-001";
  private apiKey: string;
  private baseUrl: string;

  constructor(apiKey: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl || "https://generativelanguage.googleapis.com/v1beta";
  }

  async generateImage(
    prompt: string,
    options?: { model?: string; aspectRatio?: ImageAspectRatio }
  ): Promise<{ imageUrl: string; model: string }> {
    const model = (options?.model || this.defaultModel).trim();
    const aspectRatio: ImageAspectRatio = options?.aspectRatio || "16:9";
    const base = this.baseUrl.replace(/\/+$/, "");

    if (/^gemini-/i.test(model)) {
      const endpoint = `${base}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["IMAGE"],
          },
        }),
        signal: AbortSignal.timeout(60000),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(
          `Erro na API do Google Gemini Image (${res.status}): ${errText.substring(0, 250)}`
        );
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { data?: string; mimeType?: string };
            }>;
          };
        }>;
      };

      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find((part) => part.inlineData?.data);
      if (imagePart?.inlineData?.data) {
        const mime = imagePart.inlineData.mimeType || "image/png";
        return {
          imageUrl: `data:${mime};base64,${imagePart.inlineData.data}`,
          model,
        };
      }

      throw new Error("A API do Google Gemini Image não retornou dados de imagem válidos.");
    }

    const endpoint = `${base}/models/${encodeURIComponent(model)}:predict`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio,
        },
      }),
      signal: AbortSignal.timeout(60000), // 60s timeout
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Erro na API do Google Imagen (${res.status}): ${errText.substring(0, 250)}`);
    }

    const data = (await res.json()) as {
      predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
    };

    const firstPrediction = data.predictions?.[0];
    if (firstPrediction?.bytesBase64Encoded) {
      const mime = firstPrediction.mimeType || "image/jpeg";
      return {
        imageUrl: `data:${mime};base64,${firstPrediction.bytesBase64Encoded}`,
        model,
      };
    }

    throw new Error("A API do Google Imagen não retornou dados de imagem válidos.");
  }
}
