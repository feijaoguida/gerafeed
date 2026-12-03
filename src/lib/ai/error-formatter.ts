export interface FormattedAiError {
  message: string;
  statusCode: number;
}

function extractRawErrorInfo(error: unknown): {
  message: string;
  name: string;
  status?: number;
} {
  if (!error) return { message: "", name: "" };

  if (error instanceof Error) {
    const maybeStatus = (error as { status?: unknown }).status;
    return {
      message: error.message.trim(),
      name: error.name,
      status: typeof maybeStatus === "number" ? maybeStatus : undefined,
    };
  }

  if (typeof error === "string") {
    return { message: error.trim(), name: "" };
  }

  if (typeof error === "object") {
    const obj = error as Record<string, unknown>;
    return {
      message: typeof obj.message === "string" ? obj.message.trim() : "",
      name: typeof obj.name === "string" ? obj.name : "",
      status: typeof obj.status === "number" ? obj.status : undefined,
    };
  }

  return { message: "", name: "" };
}

function extractHttpStatus(message: string, directStatus?: number): number | undefined {
  if (typeof directStatus === "number" && directStatus >= 400) {
    return directStatus;
  }
  const match = message.match(/(?:HTTP|\()\s*(401|402|403|404|413|429|500|502|503|504)\b/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/**
 * Translates known AI provider errors (OpenRouter, OpenAI, Gemini, Anthropic)
 * into actionable Portuguese messages while returning `null` for internal/DB errors.
 */
export function formatAiProviderErrorForUser(
  error: unknown
): FormattedAiError | null {
  const { message, name, status: directStatus } = extractRawErrorInfo(error);
  if (!message) return null;

  const isTimeout =
    name === "TimeoutError" ||
    name === "AbortError" ||
    /timed out|due to timeout|\baborted\b/i.test(message);

  if (isTimeout) {
    return {
      statusCode: 504,
      message:
        "O provedor de IA excedeu o tempo limite nesta etapa. Para entrevistas ou vídeos muito longos com modelos gratuitos lentos, experimente usar o modo Resumo (Curto/Médio) ou um modelo mais rápido em Configurações > Inteligência Artificial.",
    };
  }

  const status = extractHttpStatus(message, directStatus);

  if (/Limite gratuito de geração de imagens da Pollinations\.ai/i.test(message)) {
    return {
      statusCode: 429,
      message,
    };
  }

  if (/FREE_LIMIT|free limit reached/i.test(message)) {
    const retrySeconds = message.match(/retry after\s+(\d+)\s*s/i)?.[1];
    const waitHint = retrySeconds
      ? ` Aguarde ${retrySeconds}s e tente novamente`
      : " Aguarde alguns segundos e tente novamente";
    return {
      statusCode: 429,
      message: `Limite gratuito de geração de imagens da Pollinations.ai atingido (sem limite disponível no momento).${waitHint}, ou configure outro provedor de imagens em Configurações > Inteligência Artificial > Imagens.`,
    };
  }

  if (
    status === 402 ||
    /insufficient[_ ]?(?:credits|quota|balance)|exceed your available credits|credit balance is too low|in-flight requests/i.test(
      message
    )
  ) {
    if (/in-flight/i.test(message)) {
      return {
        statusCode: 402,
        message:
          "Saldo de créditos insuficiente no provedor de IA para processar várias etapas simultâneas (HTTP 402). Aguarde alguns segundos para as requisições em andamento finalizarem e tente novamente, ou adicione mais créditos na sua conta (ex.: OpenRouter) em Configurações > Inteligência Artificial.",
      };
    }

    return {
      statusCode: 402,
      message:
        "Créditos insuficientes ou saldo esgotado na sua conta de Inteligência Artificial (HTTP 402). Adicione créditos no seu provedor de IA ou escolha um modelo gratuito em Configurações > Inteligência Artificial.",
    };
  }

  if (
    status === 429 ||
    /rate[_ ]?limit|too many requests|resource_exhausted|quota exceeded/i.test(
      message
    )
  ) {
    return {
      statusCode: 429,
      message:
        "Limite de requisições ou tokens por minuto atingido no provedor de IA (HTTP 429). Aguarde alguns instantes e tente novamente, ou troque o modelo em Configurações > Inteligência Artificial.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /invalid[_ ]?api[_ ]?key|incorrect api key|authentication_error|permission_denied/i.test(
      message
    )
  ) {
    return {
      statusCode: status === 403 ? 403 : 401,
      message:
        "Chave de API do provedor de IA inválida, expirada ou sem permissão. Verifique sua chave em Configurações > Inteligência Artificial.",
    };
  }

  if (
    status === 404 ||
    /model[_ ]?not[_ ]?found|no endpoints found|does not exist.*model/i.test(
      message
    )
  ) {
    return {
      statusCode: 404,
      message:
        "O modelo de IA configurado não foi encontrado ou está indisponível no provedor (HTTP 404). Escolha outro modelo em Configurações > Inteligência Artificial.",
    };
  }

  if (
    status === 413 ||
    /context[_ ]?length[_ ]?exceeded|maximum context length|prompt is too long|request too large/i.test(
      message
    )
  ) {
    return {
      statusCode: 413,
      message:
        "O conteúdo excedeu o limite de contexto suportado pelo modelo de IA configurado. Experimente o modo Resumo (Curto ou Médio) ou um modelo com janela de contexto maior em Configurações > Inteligência Artificial.",
    };
  }

  const isAiProviderContext =
    /Erro na API|OpenAI|OpenRouter|Gemini|Anthropic|Claude|overloaded|service unavailable|bad gateway/i.test(
      message
    );
  if (
    isAiProviderContext &&
    (status === 500 ||
      status === 502 ||
      status === 503 ||
      status === 504 ||
      /overloaded|service unavailable|bad gateway/i.test(message))
  ) {
    return {
      statusCode: 502,
      message:
        "O provedor de IA está temporariamente indisponível ou sobrecarregado. Aguarde alguns instantes e tente novamente.",
    };
  }

  if (/Nenhum provedor de IA configurado|API Key não configurada/i.test(message)) {
    return {
      statusCode: 400,
      message,
    };
  }

  return null;
}

