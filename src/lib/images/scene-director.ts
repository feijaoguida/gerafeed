import { getActiveAIProvider } from "../ai/service";
import { AIProvider } from "../ai/types";

export interface VisualSceneBrief {
  mainEvent: string;
  mainSubject: string;
  action: string;
  secondaryElements: string;
  setting: string;
  mood: string;
  cameraFraming: string;
  source: "ai" | "fallback";
}

export interface VisualSceneInput {
  title: string;
  summary?: string | null;
  content?: string | null;
  workspaceId?: string;
  providerOverride?: AIProvider;
}

const SCENE_DIRECTOR_SYSTEM_PROMPT = `You are an Editorial Visual Director for a digital newsroom.
Your job is to read a news article (usually in Portuguese) and translate it into ONE concrete, single-scene visual description in English for an image generation model.

STRICT RULES:
1. One news story = one single cohesive scene. Never describe collages, split panels, multiple scenes, or before/after frames.
2. Focus on ONE primary focal subject and at most 1 to 2 supporting secondary elements. Avoid dense crowds or chaotic scenes.
3. Style-agnostic ONLY: NEVER mention art style, medium, rendering, 3D, photorealistic, cartoon, drawing, camera lens, or 8k. Those are injected separately.
4. NEVER copy proper names of real people, politicians, local artists, brands, cities, or literal headlines. Convert every person, institution, or group into a concrete visual archetype (e.g., "a cheerful young Brazilian girl singing into a stage microphone" + "uniformed brass band musicians playing trumpets and saxophones behind her").
5. Convert abstract news topics (economy, legislation, policy, software, inflation, agreements) into tangible, drawable physical scenes and visual metaphors.
6. Keep all surfaces clean and unbranded: never include text signs, banners with words, readable computer/phone screens, logos, jerseys with letters, or newspaper headlines.
7. Output ONLY valid raw JSON (no markdown fences, no commentary) with exact string keys:
{
  "mainEvent": "One concise English sentence describing the single core visual event.",
  "mainSubject": "Noun phrase only for one primary focal subject as a concrete visual archetype (no leading verb, e.g., 'a cheerful teenage student carrying a backpack').",
  "action": "Action phrase starting with a verb/participle describing what the subject is doing right now (e.g., 'walking confidently through the open glass doors of a modern school building').",
  "secondaryElements": "1 to 2 supporting visual elements (or empty string if unnecessary).",
  "setting": "Concrete physical location with recognizable visual landmarks and natural lighting.",
  "mood": "Emotional and editorial atmosphere (e.g., 'warm, festive, and joyful').",
  "cameraFraming": "Horizontal framing and camera angle (e.g., 'medium wide horizontal shot from audience eye level')."
}`;

/**
 * Strips HTML markup, collapses whitespace, and truncates safely to maxChars.
 */
export function stripHtmlAndTruncate(text: string, maxChars: number): string {
  if (!text) return "";
  const plain = text
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxChars) return plain;
  const sliced = plain.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
}

function sanitizeField(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

/**
 * Domain-aware deterministic visual scene fallback when text AI is unavailable or fails.
 * Never dumps raw Portuguese proper nouns into the image prompt.
 */
export function buildFallbackVisualScene(input: {
  title: string;
  summary?: string | null;
  content?: string | null;
}): VisualSceneBrief {
  const combined = stripHtmlAndTruncate(
    `${input.title || ""} ${input.summary || ""} ${input.content || ""}`,
    1200
  ).toLowerCase();

  if (/(natal|concerto|show|música|musical|orquestra|palco|festival|cultura|teatro|cantor|cantora)/.test(combined)) {
    return {
      mainEvent: "a live cultural stage performance at a festive public celebration",
      mainSubject: "a charismatic lead performer at the center of an illuminated stage",
      action: "performing expressively in front of a classic microphone",
      secondaryElements: "uniformed musicians playing brass instruments behind and warm glowing festive stage lights",
      setting: "an open-air cultural auditorium decorated with warm golden lights and festive ornaments",
      mood: "warm, festive, joyful, and inspiring",
      cameraFraming: "medium wide horizontal shot from audience eye level",
      source: "fallback",
    };
  }

  if (/\b(tribunal|stf|justiça|juiz|julgamento|supremo|processo|advogado|lei|jurídic)/.test(combined)) {
    return {
      mainEvent: "a formal judicial hearing inside a solemn courthouse hall",
      mainSubject: "a magistrate seated behind a polished wooden bench",
      action: "reviewing official legal documents while addressing the courtroom",
      secondaryElements: "wooden gavel, bound law books, and warm architectural columns in the background",
      setting: "a grand wood-paneled courtroom bathed in soft daylight from tall windows",
      mood: "serious, solemn, and authoritative",
      cameraFraming: "medium horizontal shot with balanced architectural perspective",
      source: "fallback",
    };
  }

  if (/(congresso|senado|câmara|governo|planalto|presidente|ministro|prefeito|eleição|política|deputado)/.test(combined)) {
    return {
      mainEvent: "a public policy announcement at a formal civic podium",
      mainSubject: "a public official standing at a sleek wooden podium",
      action: "gesturing calmly while speaking to reporters during a press briefing",
      secondaryElements: "unbranded broadcast microphones on the podium and soft press camera lights",
      setting: "a bright modern government press hall with clean architectural lines",
      mood: "formal, informative, and civic",
      cameraFraming: "medium horizontal editorial shot at eye level",
      source: "fallback",
    };
  }

  if (/(\bfutebol\b|estádio|\bjogo\b|campeonato|\bgol\b|\bcopa\b|atleta|esporte|torcida|corrida|olimp)/.test(combined)) {
    return {
      mainEvent: "an intense athletic moment during a championship match",
      mainSubject: "an agile soccer player in a clean unbranded kit",
      action: "sprinting forward and controlling the ball on lush green turf",
      secondaryElements: "a defending player trailing behind and glowing stadium floodlights",
      setting: "a vast modern sports stadium at dusk with softly blurred stands in the background",
      mood: "energetic, dynamic, and triumphant",
      cameraFraming: "low-angle dynamic wide horizontal action shot",
      source: "fallback",
    };
  }

  if (/(saúde|hospital|vacina|médic|ciência|pesquisa|laboratório|vírus|remédio|clínica)/.test(combined)) {
    return {
      mainEvent: "a breakthrough scientific research session in a modern laboratory",
      mainSubject: "a focused researcher wearing a crisp white lab coat and protective glasses",
      action: "examining a glowing glass sample vial under precision laboratory light",
      secondaryElements: "clean optical microscope and organized glassware on a spotless workbench",
      setting: "a bright, contemporary medical research laboratory with cool daylight",
      mood: "clean, hopeful, and analytical",
      cameraFraming: "medium horizontal shot with shallow depth of field",
      source: "fallback",
    };
  }

  if (/(energia|solar|eólica|clima|ambiental|floresta|sustent|desmatamento|verde|reciclag)/.test(combined)) {
    return {
      mainEvent: "clean renewable energy infrastructure operating in a sunlit landscape",
      mainSubject: "a renewable energy engineer wearing a safety helmet and high-visibility vest",
      action: "inspecting rows of gleaming solar panels in the open field",
      secondaryElements: "sleek wind turbines turning gently on distant rolling hills",
      setting: "a bright sunlit countryside landscape beneath a clear sky with soft clouds",
      mood: "optimistic, forward-looking, and serene",
      cameraFraming: "wide horizontal landscape shot with clear foreground subject",
      source: "fallback",
    };
  }

  if (/(economia|mercado|bolsa|investimento|dólar|juros|inflação|banco|empresa|negócios|pib|comércio)/.test(combined)) {
    return {
      mainEvent: "financial analysts reviewing economic growth trends in a modern office",
      mainSubject: "an experienced financial analyst in smart business attire",
      action: "discussing upward market trends over clean geometric chart visuals",
      secondaryElements: "minimalist glass desk, coffee cup, and blurred city skyline through windows",
      setting: "a bright glass-walled executive office overlooking a modern financial district",
      mood: "professional, focused, and analytical",
      cameraFraming: "medium horizontal shot from across the conference table",
      source: "fallback",
    };
  }

  if (/(\bia\b|inteligência artificial|tecnologia|software|\bchip\b|robô|ciber|digital|startup|dados|\bapp\b)/.test(combined)) {
    return {
      mainEvent: "software engineers collaborating on next-generation computing technology",
      mainSubject: "a focused technology engineer working in a modern innovation studio",
      action: "calibrating an illuminated holographic hardware prototype on a clean workbench",
      secondaryElements: "subtle glowing fiber-optic light trails and sleek unbranded monitors",
      setting: "a sleek modern tech lab with warm ambient accents and cool studio lighting",
      mood: "innovative, crisp, and forward-looking",
      cameraFraming: "medium wide horizontal shot with clean foreground focus",
      source: "fallback",
    };
  }

  if (/(escola|universidade|educação|aluno|professor|ensino|enem|estudante|livro)/.test(combined)) {
    return {
      mainEvent: "engaged learning inside a modern sunlit classroom",
      mainSubject: "an enthusiastic teacher guiding students in an interactive lesson",
      action: "pointing toward a physical science model on a shared table",
      secondaryElements: "open notebooks, neatly arranged books, and warm daylight through tall windows",
      setting: "a welcoming, bright contemporary classroom or university library",
      mood: "warm, encouraging, and educational",
      cameraFraming: "medium horizontal shot at eye level",
      source: "fallback",
    };
  }

  if (/(agro|colheita|fazenda|safra|rural|produtor|pecuária|trator|campo)/.test(combined)) {
    return {
      mainEvent: "modern agricultural production during golden hour harvest",
      mainSubject: "a farmer standing beside lush healthy crops in the field",
      action: "inspecting ripe golden grain stalks at sunrise",
      secondaryElements: "a modern green harvester working smoothly in the far background",
      setting: "expansive rolling farmland bathed in warm early morning sunlight",
      mood: "grounded, productive, and warm",
      cameraFraming: "wide horizontal shot with foreground subject",
      source: "fallback",
    };
  }

  if (/(trânsito|rua|avenida|chuva|cidade|transporte|metrô|ônibus|obra|aeroporto|rodovia)/.test(combined)) {
    return {
      mainEvent: "daily civic life unfolding along a busy metropolitan avenue",
      mainSubject: "commuters and urban transit moving smoothly through a city intersection",
      action: "walking across a sunlit crosswalk beneath modern city architecture",
      secondaryElements: "street trees, contemporary transit vehicles, and warm city daylight",
      setting: "a clean vibrant modern city avenue framed by glass buildings and trees",
      mood: "active, observational, and urban",
      cameraFraming: "wide horizontal street-level editorial shot",
      source: "fallback",
    };
  }

  return {
    mainEvent: "an editorial scene illustrating a significant contemporary news event",
    mainSubject: "a journalist and key community figures gathered at a briefing location",
    action: "observing and documenting an unfolding civic announcement",
    secondaryElements: "clean unbranded microphones, notebooks, and natural ambient surroundings",
    setting: "a well-lit contemporary public venue with clean architectural depth",
    mood: "informative, balanced, and journalistic",
    cameraFraming: "medium wide horizontal editorial shot at eye level",
    source: "fallback",
  };
}

function parseVisualSceneJson(raw: string): VisualSceneBrief | null {
  if (!raw || !raw.trim()) return null;

  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  const jsonCandidate = cleaned.slice(firstBrace, lastBrace + 1);
  const parsed = JSON.parse(jsonCandidate) as Record<string, unknown>;

  const mainEvent = sanitizeField(parsed.mainEvent, 220);
  const mainSubject = sanitizeField(parsed.mainSubject, 180);
  const action = sanitizeField(parsed.action, 180);
  const secondaryElements = sanitizeField(parsed.secondaryElements, 180);
  const setting = sanitizeField(parsed.setting, 200);
  const mood = sanitizeField(parsed.mood, 100) || "informative and balanced";
  const cameraFraming =
    sanitizeField(parsed.cameraFraming, 140) ||
    "medium wide horizontal shot at eye level";

  if (!mainEvent || !mainSubject || !setting) {
    return null;
  }

  return {
    mainEvent,
    mainSubject,
    action: action || "standing as the central focus of the scene",
    secondaryElements,
    setting,
    mood,
    cameraFraming,
    source: "ai",
  };
}

/**
 * Stage 1: Uses the workspace's active text LLM to interpret a news article
 * into a structured, concrete English visual scene brief without any style directives.
 * Falls back safely to deterministic domain mapping if the LLM is unavailable or fails.
 */
export async function extractVisualSceneWithAI(
  input: VisualSceneInput
): Promise<VisualSceneBrief> {
  const cleanTitle = stripHtmlAndTruncate(input.title || "", 240);
  const cleanSummary = stripHtmlAndTruncate(input.summary || "", 500);
  const cleanContent = stripHtmlAndTruncate(input.content || "", 1800);

  if (!cleanTitle && !cleanSummary && !cleanContent) {
    return buildFallbackVisualScene(input);
  }

  try {
    const provider =
      input.providerOverride ??
      (input.workspaceId ? await getActiveAIProvider(undefined, input.workspaceId) : null);

    if (!provider || typeof provider.completePrompt !== "function") {
      return buildFallbackVisualScene(input);
    }

    const userPrompt = [
      `Headline: ${cleanTitle || "Untitled News Story"}`,
      cleanSummary ? `Summary: ${cleanSummary}` : "",
      cleanContent ? `Article Excerpt: ${cleanContent}` : "",
      "",
      "Return ONLY the raw JSON object describing ONE clear visual scene in English.",
    ]
      .filter(Boolean)
      .join("\n");

    const rawResponse = await provider.completePrompt(
      SCENE_DIRECTOR_SYSTEM_PROMPT,
      userPrompt,
      {
        temperature: 0.3,
        maxTokens: 350,
        timeoutMs: 15000,
      }
    );

    const parsed = parseVisualSceneJson(rawResponse);
    if (parsed) {
      return parsed;
    }

    console.warn(
      "[SceneDirector] Resposta da IA de texto não retornou JSON visual válido; usando fallback determinístico."
    );
  } catch (err) {
    console.warn(
      "[SceneDirector] Falha ao extrair cena visual com IA; usando fallback determinístico:",
      err instanceof Error ? err.message : err
    );
  }

  return buildFallbackVisualScene(input);
}
