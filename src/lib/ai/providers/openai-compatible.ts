import {
  AIProvider,
  AIProviderConfig,
  GenerateArticleInput,
  GeneratedArticle,
  AIConnectionResult,
  buildArticlePrompts,
  parseAIJsonResponse,
} from "../types";

export class OpenAICompatibleProvider implements AIProvider {
  name = "OpenAI-Compatible";
  model: string;
  private apiKey: string;
  private baseUrl: string;

  constructor(config: AIProviderConfig) {
    this.model = config.model || "deepseek-chat";
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || "https://api.deepseek.com/v1";
  }

  private async readSseOrJsonContent(
    res: Response,
    inactivityTimeoutMs: number
  ): Promise<string> {
    const contentType = (res.headers.get("content-type") || "").toLowerCase();

    if (!contentType.includes("text/event-stream") || !res.body) {
      const data = await res.json();
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) {
        throw new Error("A API OpenAI-Compatible não retornou nenhum texto.");
      }
      return rawContent;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const parts: string[] = [];

    const readWithIdleTimeout = async () => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      try {
        return await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              reject(
                new DOMException(
                  "The operation was aborted due to timeout",
                  "TimeoutError"
                )
              );
            }, inactivityTimeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    try {
      while (true) {
        const { value, done } = await readWithIdleTimeout();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const token = parsed.choices?.[0]?.delta?.content;
            if (typeof token === "string" && token.length > 0) {
              parts.push(token);
            }
          } catch {
            // Ignore partial/keepalive SSE comments
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    const combined = parts.join("").trim();
    if (!combined) {
      throw new Error("A API OpenAI-Compatible não retornou nenhum texto.");
    }
    return combined;
  }

  async completePrompt(
    systemPrompt: string,
    userPrompt: string,
    options?: { temperature?: number; timeoutMs?: number; maxTokens?: number }
  ): Promise<string> {
    const cleanBaseUrl = this.baseUrl.replace(/\/+$/, "");
    const endpoint = cleanBaseUrl.endsWith("/chat/completions")
      ? cleanBaseUrl
      : `${cleanBaseUrl}/chat/completions`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }

    const isOpenRouter = cleanBaseUrl.toLowerCase().includes("openrouter.ai");
    const timeoutMs = options?.timeoutMs ?? 120000;

    const sendRequest = async (includeReasoningOff: boolean) => {
      const payload: Record<string, unknown> = {
        model: this.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: options?.temperature ?? 0.7,
        stream: true,
      };
      if (typeof options?.maxTokens === "number" && options.maxTokens > 0) {
        payload.max_tokens = options.maxTokens;
      } else if (isOpenRouter) {
        payload.max_tokens = 4096;
      }
      if (includeReasoningOff) {
        payload.reasoning = { enabled: false };
      }

      return fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
    };

    let res = await sendRequest(isOpenRouter);
    if (!res.ok && res.status === 400 && isOpenRouter) {
      res = await sendRequest(false);
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Erro na API OpenAI-Compatible (${res.status}): ${errText.substring(0, 200)}`
      );
    }

    return this.readSseOrJsonContent(res, Math.min(timeoutMs, 90000));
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
      const cleanBaseUrl = this.baseUrl.replace(/\/+$/, "");
      const endpoint = cleanBaseUrl.endsWith("/chat/completions")
        ? cleanBaseUrl
        : `${cleanBaseUrl}/chat/completions`;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (this.apiKey) {
        headers["Authorization"] = `Bearer ${this.apiKey}`;
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: "user", content: "Responda: {\"status\":\"ok\"}" }],
          max_tokens: 15,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Falha OpenAI-Compatible HTTP ${res.status}: ${errText.substring(0, 150)}`);
      }

      return {
        connected: true,
        provider: this.name,
        model: this.model,
        message: `Conexão com endpoint OpenAI-Compatible (${this.model}) estabelecida com sucesso!`,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Erro desconhecido na conexão OpenAI-Compatible";
      return {
        connected: false,
        provider: this.name,
        model: this.model,
        message: msg,
      };
    }
  }
}
