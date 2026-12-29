import OpenAI from "openai";
import {
  AIProvider,
  AIProviderConfig,
  GenerateArticleInput,
  GeneratedArticle,
  AIConnectionResult,
  buildArticlePrompts,
  parseAIJsonResponse,
} from "../types";

export class OpenAIProvider implements AIProvider {
  name = "OpenAI";
  model: string;
  private client: OpenAI;

  constructor(config: AIProviderConfig) {
    this.model = config.model || "gpt-4o-mini";
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl || undefined,
      timeout: 120000,
    });
  }

  private usesDefaultTemperatureOnly(): boolean {
    return /^(?:o\d+(?:-|$)|gpt-(?:[5-9]|\d{2,})(?:[-.]|$))/i.test(
      this.model.trim()
    );
  }

  private isUnsupportedTemperatureError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const err = error as { status?: unknown; message?: unknown; param?: unknown };
    const status = typeof err.status === "number" ? err.status : undefined;
    const message = typeof err.message === "string" ? err.message : "";
    const param = typeof err.param === "string" ? err.param : "";
    return (
      (status === 400 || status === undefined) &&
      (param === "temperature" ||
        /'temperature'\s+does not support|unsupported.*temperature/i.test(message))
    );
  }

  async completePrompt(
    systemPrompt: string,
    userPrompt: string,
    options?: { temperature?: number; timeoutMs?: number }
  ): Promise<string> {
    const omitTemperature = this.usesDefaultTemperatureOnly();
    const requestTimeout = { timeout: options?.timeoutMs ?? 120000 };
    const basePayload = {
      model: this.model,
      messages: [
        { role: "system" as const, content: systemPrompt },
        { role: "user" as const, content: userPrompt },
      ],
      response_format: { type: "json_object" as const },
    };

    let response;
    if (omitTemperature) {
      response = await this.client.chat.completions.create(
        basePayload,
        requestTimeout
      );
    } else {
      try {
        response = await this.client.chat.completions.create(
          {
            ...basePayload,
            temperature: options?.temperature ?? 0.7,
          },
          requestTimeout
        );
      } catch (error) {
        if (!this.isUnsupportedTemperatureError(error)) {
          throw error;
        }
        response = await this.client.chat.completions.create(
          basePayload,
          requestTimeout
        );
      }
    }

    const rawContent = response.choices[0]?.message?.content;
    if (!rawContent) {
      throw new Error("A API da OpenAI não retornou nenhum conteúdo.");
    }
    return rawContent;
  }

  async generateArticle(input: GenerateArticleInput): Promise<GeneratedArticle> {
    const { systemPrompt, userPrompt } = buildArticlePrompts(input);
    const rawContent = await this.completePrompt(systemPrompt, userPrompt, {
      temperature: 0.7,
      timeoutMs: 120000,
    });

    const parsed = parseAIJsonResponse<Record<string, unknown>>(rawContent);
    return {
      relevant: Boolean(parsed.relevant),
      score: typeof parsed.score === "number" ? parsed.score : 5.0,
      title: typeof parsed.title === "string" ? parsed.title : input.originalTitle,
      summary: typeof parsed.summary === "string" ? parsed.summary : "",
      content: typeof parsed.content === "string" ? parsed.content : `<p>${input.originalTitle}</p>`,
      suggestedCategoryId: typeof parsed.suggestedCategoryId === "string" ? parsed.suggestedCategoryId : null,
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
      seoFocusKeyword: typeof parsed.seoFocusKeyword === "string" ? parsed.seoFocusKeyword : "",
      seoTitle:
        typeof parsed.seoTitle === "string"
          ? parsed.seoTitle
          : typeof parsed.title === "string"
          ? parsed.title
          : input.originalTitle,
      seoDescription:
        typeof parsed.seoDescription === "string"
          ? parsed.seoDescription
          : typeof parsed.summary === "string"
          ? parsed.summary
          : "",
    };
  }

  async testConnection(): Promise<AIConnectionResult> {
    try {
      const response = await this.client.chat.completions.create(
        {
          model: this.model,
          messages: [{ role: "user", content: "Responda 'ok' em JSON: {\"status\": \"ok\"}" }],
          response_format: { type: "json_object" },
          max_completion_tokens: this.usesDefaultTemperatureOnly() ? 256 : 32,
        },
        { timeout: 20000 }
      );

      if (response.choices[0]?.message?.content) {
        return {
          connected: true,
          provider: this.name,
          model: this.model,
          message: "Conexão com OpenAI estabelecida com sucesso!",
        };
      }
      throw new Error("Sem resposta válida do modelo.");
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Erro desconhecido na conexão com OpenAI";
      return {
        connected: false,
        provider: this.name,
        model: this.model,
        message: msg,
      };
    }
  }
}
