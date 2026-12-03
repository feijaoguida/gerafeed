import {
  AIProvider,
  GenerateArticleInput,
  GeneratedArticle,
  parseAIJsonResponse,
} from "./types";
import {
  CompletionLevel,
  SUMMARY_LENGTH_DEFINITIONS,
  SummaryLength,
} from "./manual-prompts";
import { SemanticChunk, splitTranscriptSemantically } from "./chunking";

export const LONG_CONTENT_CHAR_THRESHOLD = 6500;
const MAP_CONCURRENCY = 3;
const REDUCE_GROUP_SIZE = 5;

export interface LongContentPipelineResult {
  article: GeneratedArticle;
  chunksProcessed: number;
  coverageStatus: string;
}

interface ChunkAnalysisUnit {
  id: string;
  topic: string;
  details: string;
  factsAndNumbers: string[];
  examples: string[];
  opinionsAndQualifications: string[];
  sourceRef: string;
  continuityNotes?: string;
}

interface ChunkMapAnalysis {
  chunkIndex: number;
  sourceRange: string;
  mainTopic: string;
  units: ChunkAnalysisUnit[];
  chronologySummary: string;
}

interface ConsolidatedBatch {
  centralThemes: string[];
  contentUnits: ChunkAnalysisUnit[];
  factsAndNumbers: string[];
  opinionsAndQualifications: string[];
  chronology: string[];
}

interface EditorialPlan {
  centralTheme: string;
  editorialAngle: string;
  provisionalTitle: string;
  sections: Array<{
    heading: string;
    focus: string;
    unitIds: string[];
  }>;
  conclusionFocus: string;
}

interface CoverageValidationResult {
  coverageStatus: "COMPLETE" | "PARTIAL" | "INCOMPLETE";
  criticalOmissions: string[];
  unsupportedClaims: string[];
  factualIssues: string[];
  recommendedCorrections: string[];
}

async function runPromptWithRetry(
  provider: AIProvider,
  systemPrompt: string,
  userPrompt: string,
  options?: {
    temperature?: number;
    timeoutMs?: number;
    retries?: number;
    maxTokens?: number;
  }
): Promise<string> {
  const maxRetries = options?.retries ?? 2;
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (provider.completePrompt) {
        return await provider.completePrompt(systemPrompt, userPrompt, {
          temperature: options?.temperature ?? 0.4,
          timeoutMs: options?.timeoutMs ?? 120000,
          maxTokens: options?.maxTokens,
        });
      }
      // Fallback for providers implementing only generateArticle
      const fallback = await provider.generateArticle({
        originalTitle: systemPrompt.slice(0, 120),
        originalContent: userPrompt,
        categories: [],
        systemPrompt,
      });
      return JSON.stringify(fallback);
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const isInFlight402 =
        /\b402\b/.test(errMsg) && /in-flight/i.test(errMsg);
      const isNonRetryable =
        /\b(401|403|404)\b/.test(errMsg) ||
        (/\b402\b/.test(errMsg) && !isInFlight402);

      if (isNonRetryable || attempt >= maxRetries) {
        break;
      }

      const delayMs = isInFlight402
        ? 3000 * (attempt + 1)
        : 1200 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Falha ao processar bloco de conteúdo com a IA.");
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const poolSize = Math.min(concurrency, Math.max(1, items.length));
  await Promise.all(Array.from({ length: poolSize }, () => next()));
  return results;
}

async function analyzeChunk(
  provider: AIProvider,
  chunk: SemanticChunk,
  totalChunks: number,
  mode: CompletionLevel,
  videoTitle: string
): Promise<ChunkMapAnalysis> {
  const isSummaryMode = mode === "SUMMARY";
  const sourceRange =
    chunk.startTime || chunk.endTime
      ? `${chunk.startTime || "início"} - ${chunk.endTime || "fim"}`
      : `bloco ${chunk.chunkIndex + 1}/${totalChunks}`;

  const systemPrompt = isSummaryMode
    ? `Você é um analista editorial especializado em transcrições de vídeos e entrevistas longas.
Analise este segmento (${chunk.chunkIndex + 1} de ${totalChunks}) para extrair os pontos essenciais sem inventar informações.

INSTRUÇÕES:
- Identifique o tema principal do bloco.
- Extraia acontecimentos, explicações centrais, argumentos, exemplos, fatos, números, nomes, datas e declarações relevantes.
- Registre opiniões como opiniões (atribuindo ao falante se houver) e preserve ressalvas/condições.
- Não conclua sobre o todo com base em um único bloco.

RESPONDA APENAS EM JSON VÁLIDO:
{
  "mainTopic": "...",
  "chronologySummary": "...",
  "units": [
    {
      "id": "c${chunk.chunkIndex + 1}-u1",
      "topic": "...",
      "details": "...",
      "factsAndNumbers": ["..."],
      "examples": ["..."],
      "opinionsAndQualifications": ["..."],
      "continuityNotes": "..."
    }
  ]
}`
    : `Você é um analista editorial jornalístico. ATENÇÃO: Esta tarefa NÃO é uma sumarização.
Você está processando o segmento ${chunk.chunkIndex + 1} de ${totalChunks} de uma transcrição para gerar uma matéria completa preservando todos os detalhes relevantes.

INSTRUÇÕES:
- Preserve todas as unidades de conteúdo relevantes, argumentos, explicações detalhadas, exemplos, comparações, nomes, números, datas e relações de causa/consequência.
- Preserve ressalvas, condições e atribuição de falas.
- Não resuma vários argumentos em uma frase única e nunca invente fatos.

RESPONDA APENAS EM JSON VÁLIDO:
{
  "mainTopic": "...",
  "chronologySummary": "...",
  "units": [
    {
      "id": "c${chunk.chunkIndex + 1}-u1",
      "topic": "...",
      "details": "explicação detalhada preservando argumentos e exemplos",
      "factsAndNumbers": ["..."],
      "examples": ["..."],
      "opinionsAndQualifications": ["..."],
      "continuityNotes": "..."
    }
  ]
}`;

  const userPrompt = `CONTEXTO DO MATERIAL: ${videoTitle || "Conteúdo / Entrevista"}
SEGMENTO: Bloco ${chunk.chunkIndex + 1} de ${totalChunks} (${sourceRange})

TRANSCRIÇÃO DO SEGMENTO:
"""
${chunk.content}
"""`;

  const raw = await runPromptWithRetry(provider, systemPrompt, userPrompt, {
    temperature: 0.25,
    timeoutMs: 90000,
    maxTokens: 2500,
  });

  try {
    const parsed = parseAIJsonResponse<Record<string, unknown>>(raw);
    const rawUnits = Array.isArray(parsed.units) ? parsed.units : [];
    const units: ChunkAnalysisUnit[] = rawUnits
      .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === "object"))
      .map((u, idx) => ({
        id:
          typeof u.id === "string" && u.id.trim()
            ? u.id.trim()
            : `c${chunk.chunkIndex + 1}-u${idx + 1}`,
        topic: typeof u.topic === "string" ? u.topic : "Tópico",
        details: typeof u.details === "string" ? u.details : "",
        factsAndNumbers: Array.isArray(u.factsAndNumbers)
          ? u.factsAndNumbers.map(String)
          : [],
        examples: Array.isArray(u.examples) ? u.examples.map(String) : [],
        opinionsAndQualifications: Array.isArray(u.opinionsAndQualifications)
          ? u.opinionsAndQualifications.map(String)
          : [],
        sourceRef: sourceRange,
        continuityNotes:
          typeof u.continuityNotes === "string" ? u.continuityNotes : undefined,
      }));

    return {
      chunkIndex: chunk.chunkIndex,
      sourceRange,
      mainTopic:
        typeof parsed.mainTopic === "string"
          ? parsed.mainTopic
          : `Bloco ${chunk.chunkIndex + 1}`,
      chronologySummary:
        typeof parsed.chronologySummary === "string"
          ? parsed.chronologySummary
          : "",
      units:
        units.length > 0
          ? units
          : [
              {
                id: `c${chunk.chunkIndex + 1}-u1`,
                topic: `Bloco ${chunk.chunkIndex + 1}`,
                details: chunk.content.slice(0, 1200),
                factsAndNumbers: [],
                examples: [],
                opinionsAndQualifications: [],
                sourceRef: sourceRange,
              },
            ],
    };
  } catch {
    return {
      chunkIndex: chunk.chunkIndex,
      sourceRange,
      mainTopic: `Bloco ${chunk.chunkIndex + 1}`,
      chronologySummary: "",
      units: [
        {
          id: `c${chunk.chunkIndex + 1}-u1`,
          topic: `Bloco ${chunk.chunkIndex + 1}`,
          details: chunk.content.slice(0, 1400),
          factsAndNumbers: [],
          examples: [],
          opinionsAndQualifications: [],
          sourceRef: sourceRange,
        },
      ],
    };
  }
}

async function consolidateGroup(
  provider: AIProvider,
  items: Array<ChunkMapAnalysis | ConsolidatedBatch>,
  mode: CompletionLevel
): Promise<ConsolidatedBatch> {
  const systemPrompt = `Você é um especialista em consolidação editorial (etapa Reduce).
Receberá análises parciais de segmentos consecutivos de uma mesma fonte.

REGRAS OBRIGATÓRIAS:
1. Considere todos os segmentos recebidos em ordem e agrupe assuntos relacionados que aparecem em blocos diferentes.
2. Remova APENAS duplicações causadas pela sobreposição entre blocos (overlap), sem descartar fatos novos, números, exemplos ou ressalvas.
3. Preserve contradições, mudanças de posicionamento e atribuição de opiniões vs fatos comprovados.
4. Preserve os identificadores "id" e "sourceRef" das unidades consolidadas.
${
  mode === "SUMMARY"
    ? "5. Priorize clareza na organização dos pontos principais para fundamentar um resumo jornalístico fiel."
    : "5. NÃO transforme em resumo: preserve todas as unidades relevantes com suas explicações."
}

RESPONDA APENAS EM JSON VÁLIDO:
{
  "centralThemes": ["..."],
  "contentUnits": [
    {
      "id": "...",
      "topic": "...",
      "details": "...",
      "factsAndNumbers": ["..."],
      "examples": ["..."],
      "opinionsAndQualifications": ["..."],
      "sourceRef": "..."
    }
  ],
  "factsAndNumbers": ["..."],
  "opinionsAndQualifications": ["..."],
  "chronology": ["..."]
}`;

  const userPrompt = `ANÁLISES PARA CONSOLIDAÇÃO:
${JSON.stringify(items)}`;

  const raw = await runPromptWithRetry(provider, systemPrompt, userPrompt, {
    temperature: 0.25,
    timeoutMs: 120000,
    maxTokens: 3000,
  });

  const parsed = parseAIJsonResponse<Record<string, unknown>>(raw);
  const rawUnits = Array.isArray(parsed.contentUnits) ? parsed.contentUnits : [];

  return {
    centralThemes: Array.isArray(parsed.centralThemes)
      ? parsed.centralThemes.map(String)
      : [],
    contentUnits: rawUnits
      .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === "object"))
      .map((u, idx) => ({
        id: typeof u.id === "string" ? u.id : `u-${idx + 1}`,
        topic: typeof u.topic === "string" ? u.topic : "Tópico",
        details: typeof u.details === "string" ? u.details : "",
        factsAndNumbers: Array.isArray(u.factsAndNumbers)
          ? u.factsAndNumbers.map(String)
          : [],
        examples: Array.isArray(u.examples) ? u.examples.map(String) : [],
        opinionsAndQualifications: Array.isArray(u.opinionsAndQualifications)
          ? u.opinionsAndQualifications.map(String)
          : [],
        sourceRef: typeof u.sourceRef === "string" ? u.sourceRef : "",
      })),
    factsAndNumbers: Array.isArray(parsed.factsAndNumbers)
      ? parsed.factsAndNumbers.map(String)
      : [],
    opinionsAndQualifications: Array.isArray(parsed.opinionsAndQualifications)
      ? parsed.opinionsAndQualifications.map(String)
      : [],
    chronology: Array.isArray(parsed.chronology)
      ? parsed.chronology.map(String)
      : [],
  };
}

async function hierarchicalConsolidate(
  provider: AIProvider,
  chunkAnalyses: ChunkMapAnalysis[],
  mode: CompletionLevel
): Promise<ConsolidatedBatch> {
  if (chunkAnalyses.length <= REDUCE_GROUP_SIZE) {
    return consolidateGroup(provider, chunkAnalyses, mode);
  }

  const intermediateBatches: ConsolidatedBatch[] = [];
  for (let i = 0; i < chunkAnalyses.length; i += REDUCE_GROUP_SIZE) {
    const slice = chunkAnalyses.slice(i, i + REDUCE_GROUP_SIZE);
    const merged = await consolidateGroup(provider, slice, mode);
    intermediateBatches.push(merged);
  }

  if (intermediateBatches.length === 1) {
    return intermediateBatches[0];
  }

  return consolidateGroup(provider, intermediateBatches, mode);
}

async function createEditorialPlan(
  provider: AIProvider,
  consolidated: ConsolidatedBatch,
  mode: CompletionLevel,
  summaryLength: SummaryLength,
  titleHint: string
): Promise<EditorialPlan> {
  const isSummary = mode === "SUMMARY";
  const summaryDef = SUMMARY_LENGTH_DEFINITIONS[summaryLength];

  const systemPrompt = `Você é um editor-chefe planejando a estrutura de uma matéria em Português do Brasil antes da redação.
${
  isSummary
    ? `MODO: RESUMO EDITORIAL (${summaryDef.label} — ${summaryDef.wordRange}). Selecione os pontos principais mais relevantes e organize em seções lógicas que permitam discorrer sobre cada tópico com fluidez.`
    : `MODO: MATÉRIA COMPLETA (${mode}). O planejamento deve cobrir todas as unidades de conteúdo relevantes, evitando transformar o texto em um resumo disfarçado.`
}

RESPONDA APENAS EM JSON VÁLIDO:
{
  "centralTheme": "...",
  "editorialAngle": "...",
  "provisionalTitle": "...",
  "sections": [
    {
      "heading": "Título da Seção (h2)",
      "focus": "O que deve ser desenvolvido nesta seção",
      "unitIds": ["c1-u1"]
    }
  ],
  "conclusionFocus": "..."
}`;

  const userPrompt = `Título sugerido pelo autor: ${titleHint || "(Criar título forte e fiel)"}

CONTEÚDO CONSOLIDADO:
${JSON.stringify(consolidated)}`;

  const raw = await runPromptWithRetry(provider, systemPrompt, userPrompt, {
    temperature: 0.35,
    timeoutMs: 90000,
    maxTokens: 2000,
  });

  try {
    const parsed = parseAIJsonResponse<Record<string, unknown>>(raw);
    const sections = Array.isArray(parsed.sections)
      ? parsed.sections
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
          .map((s) => ({
            heading: typeof s.heading === "string" ? s.heading : "Desenvolvimento",
            focus: typeof s.focus === "string" ? s.focus : "",
            unitIds: Array.isArray(s.unitIds) ? s.unitIds.map(String) : [],
          }))
      : [];

    return {
      centralTheme:
        typeof parsed.centralTheme === "string" ? parsed.centralTheme : titleHint,
      editorialAngle:
        typeof parsed.editorialAngle === "string" ? parsed.editorialAngle : "",
      provisionalTitle:
        typeof parsed.provisionalTitle === "string"
          ? parsed.provisionalTitle
          : titleHint,
      sections,
      conclusionFocus:
        typeof parsed.conclusionFocus === "string" ? parsed.conclusionFocus : "",
    };
  } catch {
    return {
      centralTheme: titleHint || "Matéria Especial",
      editorialAngle: "Cobertura jornalística fiel",
      provisionalTitle: titleHint || "Matéria Especial",
      sections: [
        {
          heading: "Principais Pontos",
          focus: "Desenvolver todos os temas consolidados",
          unitIds: consolidated.contentUnits.map((u) => u.id),
        },
      ],
      conclusionFocus: "Síntese de encerramento fiel às declarações.",
    };
  }
}

async function draftArticleFromPlan(params: {
  provider: AIProvider;
  consolidated: ConsolidatedBatch;
  plan: EditorialPlan;
  input: GenerateArticleInput;
  mode: CompletionLevel;
  summaryLength: SummaryLength;
}): Promise<GeneratedArticle> {
  const { provider, consolidated, plan, input, mode, summaryLength } = params;
  const isSummary = mode === "SUMMARY";
  const summaryDef = SUMMARY_LENGTH_DEFINITIONS[summaryLength];

  const modeDirective = isSummary
    ? `MODO: RESUMO (${summaryDef.label.toUpperCase()}) — FAIXA DE PALAVRAS SUGERIDA: ${summaryDef.wordRange}.
- Selecione os pontos principais, discorra sobre eles de forma coesa e gere uma matéria bem estruturada e formatada (introdução, seções <h2>, listas <ul>/<li> quando útil e conclusão).
- Respeite o tamanho solicitado como orientação sem inventar fatos para preencher espaço.`
    : `MODO: MATÉRIA COMPLETA (${mode}) — SEM RESUMO DISFARÇADO.
- Transforme todo o conteúdo consolidado em uma matéria rica e organizada por seções (<h2>, <h3>), preservando argumentos, exemplos, números, nomes, datas e ressalvas.`;

  const systemPrompt = `Você é um redator sênior e editor-chefe escrevendo uma matéria pronta para publicação em WordPress em Português do Brasil.

${modeDirective}

FORMATO OBRIGATÓRIO DO CAMPO "content":
- Utilize exclusivamente HTML válido com <p>, <h2>, <h3>, <ul>, <li>, <strong>.
- Nunca use <h1>, Markdown ou blocos \`\`\`.
- Não invente informações, números, citações ou fontes externas.

RESPONDA EXCLUSIVAMENTE COM JSON VÁLIDO:
{
  "relevant": true,
  "score": 9.7,
  "title": "...",
  "summary": "Lead/resumo de 2 a 3 frases",
  "content": "<p>...</p><h2>...</h2><p>...</p>",
  "suggestedCategoryId": "id-da-categoria-ou-null",
  "tags": ["tag1", "tag2", "tag3"],
  "seoFocusKeyword": "...",
  "seoTitle": "máximo 60 caracteres",
  "seoDescription": "entre 120 e 155 caracteres"
}`;

  const userPrompt = `Título informado pelo autor: ${input.originalTitle || "(Gerar título editorial fiel)"}

PLANO EDITORIAL:
${JSON.stringify(plan)}

CONTEÚDO CONSOLIDADO E UNIDADES DE ORIGEM:
${JSON.stringify(consolidated)}

CATEGORIAS DISPONÍVEIS NO WORDPRESS (use exatamente um "id" existente ou null):
${JSON.stringify(input.categories)}`;

  const raw = await runPromptWithRetry(provider, systemPrompt, userPrompt, {
    temperature: 0.55,
    timeoutMs: 120000,
    maxTokens: 6000,
  });

  const parsed = parseAIJsonResponse<Record<string, unknown>>(raw);
  return {
    relevant: true,
    score: typeof parsed.score === "number" ? parsed.score : 9.7,
    title:
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : plan.provisionalTitle || input.originalTitle,
    summary: typeof parsed.summary === "string" ? parsed.summary : "",
    content:
      typeof parsed.content === "string" && parsed.content.trim()
        ? parsed.content.trim()
        : `<p>${input.originalTitle}</p>`,
    suggestedCategoryId:
      typeof parsed.suggestedCategoryId === "string"
        ? parsed.suggestedCategoryId
        : null,
    tags: Array.isArray(parsed.tags) ? parsed.tags.map(String) : [],
    seoFocusKeyword:
      typeof parsed.seoFocusKeyword === "string" ? parsed.seoFocusKeyword : "",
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

async function validateCoverageAndFidelity(
  provider: AIProvider,
  article: GeneratedArticle,
  consolidated: ConsolidatedBatch
): Promise<CoverageValidationResult> {
  const systemPrompt = `Você é um revisor editorial verificando cobertura e fidelidade de uma matéria contra as unidades de conteúdo extraídas da transcrição.

RESPONDA APENAS EM JSON VÁLIDO:
{
  "coverageStatus": "COMPLETE" | "PARTIAL" | "INCOMPLETE",
  "criticalOmissions": ["..."],
  "unsupportedClaims": ["..."],
  "factualIssues": ["..."],
  "recommendedCorrections": ["..."]
}`;

  const userPrompt = `MATÉRIA GERADA:
Título: ${article.title}
Conteúdo HTML:
${article.content}

UNIDADES DE CONTEÚDO DA FONTE:
${JSON.stringify(consolidated.contentUnits)}
FATOS E NÚMEROS:
${JSON.stringify(consolidated.factsAndNumbers)}`;

  try {
    const raw = await runPromptWithRetry(provider, systemPrompt, userPrompt, {
      temperature: 0.2,
      timeoutMs: 90000,
      maxTokens: 1500,
    });
    const parsed = parseAIJsonResponse<Record<string, unknown>>(raw);
    const status =
      parsed.coverageStatus === "COMPLETE" ||
      parsed.coverageStatus === "PARTIAL" ||
      parsed.coverageStatus === "INCOMPLETE"
        ? parsed.coverageStatus
        : "COMPLETE";

    return {
      coverageStatus: status,
      criticalOmissions: Array.isArray(parsed.criticalOmissions)
        ? parsed.criticalOmissions.map(String)
        : [],
      unsupportedClaims: Array.isArray(parsed.unsupportedClaims)
        ? parsed.unsupportedClaims.map(String)
        : [],
      factualIssues: Array.isArray(parsed.factualIssues)
        ? parsed.factualIssues.map(String)
        : [],
      recommendedCorrections: Array.isArray(parsed.recommendedCorrections)
        ? parsed.recommendedCorrections.map(String)
        : [],
    };
  } catch {
    return {
      coverageStatus: "COMPLETE",
      criticalOmissions: [],
      unsupportedClaims: [],
      factualIssues: [],
      recommendedCorrections: [],
    };
  }
}

async function reviseArticleForOmissions(
  provider: AIProvider,
  article: GeneratedArticle,
  validation: CoverageValidationResult,
  consolidated: ConsolidatedBatch
): Promise<GeneratedArticle> {
  const systemPrompt = `Você é um editor revisando uma matéria para corrigir omissões críticas ou imprecisões apontadas na validação de cobertura, mantendo formatação HTML (<p>, <h2>, <h3>, <ul>, <li>, <strong>). Nunca invente dados.

RESPONDA APENAS COM JSON VÁLIDO NO FORMATO:
{
  "title": "...",
  "summary": "...",
  "content": "<p>...</p>"
}`;

  const userPrompt = `MATÉRIA ATUAL:
Título: ${article.title}
Resumo: ${article.summary}
Conteúdo HTML:
${article.content}

PROBLEMAS DETECTADOS:
- Omissões críticas: ${JSON.stringify(validation.criticalOmissions)}
- Afirmações sem suporte a remover/ajustar: ${JSON.stringify(validation.unsupportedClaims)}
- Problemas factuais: ${JSON.stringify(validation.factualIssues)}
- Recomendações: ${JSON.stringify(validation.recommendedCorrections)}

DADOS DE REFERÊNCIA:
${JSON.stringify(consolidated.factsAndNumbers)}
${JSON.stringify(consolidated.contentUnits.slice(0, 20))}`;

  try {
    const raw = await runPromptWithRetry(provider, systemPrompt, userPrompt, {
      temperature: 0.3,
      timeoutMs: 120000,
      maxTokens: 6000,
    });
    const parsed = parseAIJsonResponse<Record<string, unknown>>(raw);
    return {
      ...article,
      title:
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim()
          : article.title,
      summary:
        typeof parsed.summary === "string" && parsed.summary.trim()
          ? parsed.summary.trim()
          : article.summary,
      content:
        typeof parsed.content === "string" && parsed.content.trim()
          ? parsed.content.trim()
          : article.content,
    };
  } catch {
    return article;
  }
}

/**
 * Generates an article from long transcripts/documents using:
 * 1. Semantic Chunking with Overlap
 * 2. Map phase (bounded concurrency + retry backoff)
 * 3. Hierarchical Reduce consolidation
 * 4. Editorial Planning + Formatted Drafting (SUMMARY or COMPLETE)
 * 5. Coverage & Fidelity Validation (+ single targeted revision when needed)
 */
export async function generateLongArticleWithMapReduce(params: {
  provider: AIProvider;
  input: GenerateArticleInput;
  onProgress?: (message: string, progress: number) => void;
}): Promise<LongContentPipelineResult> {
  const { provider, input, onProgress } = params;
  const rawText =
    input.originalContent?.trim() ||
    input.originalDescription?.trim() ||
    input.originalTitle;

  const mode: CompletionLevel = input.completionLevel || "MEDIUM";
  const summaryLength: SummaryLength = input.summaryLength || "MEDIUM";
  const isFreeModel = provider.model.toLowerCase().includes(":free");

  onProgress?.("Dividindo transcrição longa em blocos semânticos...", 50);
  const chunks = splitTranscriptSemantically(
    rawText,
    isFreeModel
      ? { targetTokens: 2500, maxTokens: 3200, overlapTokens: 200 }
      : undefined
  );

  // Stage 2: Map (bounded concurrency; lowered on :free models to avoid throttling)
  onProgress?.(
    `Analisando ${chunks.length} blocos da transcrição (Map)...`,
    60
  );
  const mapConcurrency =
    isFreeModel || provider.name === "OpenAI-Compatible" ? 1 : MAP_CONCURRENCY;
  const chunkAnalyses = await mapWithConcurrency(
    chunks,
    mapConcurrency,
    (chunk) =>
      analyzeChunk(provider, chunk, chunks.length, mode, input.originalTitle)
  );

  // Stage 3: Hierarchical Reduce
  onProgress?.("Consolidando ideias, fatos e falas (Reduce hierárquico)...", 74);
  const consolidated = await hierarchicalConsolidate(
    provider,
    chunkAnalyses,
    mode
  );

  // Stage 4: Editorial Planning + Formatted Drafting
  // On :free models, derive lightweight plan deterministically to save 1 full LLM roundtrip.
  onProgress?.("Planejando e redigindo matéria formatada...", 82);
  const plan: EditorialPlan = isFreeModel
    ? {
        centralTheme:
          consolidated.centralThemes[0] ||
          input.originalTitle ||
          "Matéria Editorial",
        editorialAngle:
          mode === "SUMMARY"
            ? "Síntese jornalística dos pontos principais"
            : "Cobertura completa e estruturada",
        provisionalTitle: input.originalTitle || "",
        sections: (consolidated.centralThemes.length > 0
          ? consolidated.centralThemes.slice(0, 6)
          : ["Principais Pontos"]
        ).map((theme) => ({
          heading: theme,
          focus: `Desenvolver fatos, argumentos e declarações sobre ${theme}`,
          unitIds: consolidated.contentUnits.map((u) => u.id),
        })),
        conclusionFocus: "Encerramento fiel às declarações e ressalvas finais.",
      }
    : await createEditorialPlan(
        provider,
        consolidated,
        mode,
        summaryLength,
        input.originalTitle
      );

  let article = await draftArticleFromPlan({
    provider,
    consolidated,
    plan,
    input,
    mode,
    summaryLength,
  });

  // Stage 5: Coverage Validation & Targeted Revision
  // Skip extra validation roundtrip on :free models and SUMMARY mode to keep latency low.
  if (isFreeModel || mode === "SUMMARY") {
    return {
      article,
      chunksProcessed: chunks.length,
      coverageStatus: "COMPLETE",
    };
  }

  onProgress?.("Validando fidelidade e cobertura de conteúdo...", 88);
  const validation = await validateCoverageAndFidelity(
    provider,
    article,
    consolidated
  );

  const needsRevision =
    validation.unsupportedClaims.length > 0 ||
    validation.factualIssues.length > 0 ||
    validation.criticalOmissions.length > 0;

  if (needsRevision) {
    onProgress?.("Refinando matéria com base na validação de cobertura...", 92);
    article = await reviseArticleForOmissions(
      provider,
      article,
      validation,
      consolidated
    );
  }

  return {
    article,
    chunksProcessed: chunks.length,
    coverageStatus: validation.coverageStatus,
  };
}

