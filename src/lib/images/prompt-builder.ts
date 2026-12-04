import {
  ImageStyle,
  IMAGE_STYLE_DEFINITIONS,
  DEFAULT_IMAGE_PROMPT_TEMPLATE,
  LEGACY_DEFAULT_IMAGE_PROMPT_TEMPLATE,
} from "./types";
import { AIProvider } from "../ai/types";
import {
  VisualSceneBrief,
  buildFallbackVisualScene,
  extractVisualSceneWithAI,
} from "./scene-director";

export interface ImagePromptInput {
  title: string;
  summary?: string | null;
  content?: string | null;
  originalTitle?: string | null;
  originalImageUrl?: string | null;
  style: ImageStyle;
  customStyle?: string;
  promptTemplate?: string;
  workspaceId?: string;
  disableAiSceneDirector?: boolean;
  providerOverride?: AIProvider;
}

const MAX_FINAL_PROMPT_CHARS = 950;
const QUALITY_TEXT_GUARD =
  "Pure visual storytelling with no text, letters, numbers, logos, or watermarks.";

/**
 * Transparently upgrades the legacy default template to the two-stage template
 * while keeping any user-customized template intact.
 */
export function resolveEffectivePromptTemplate(template?: string): string {
  const trimmed = template?.trim();
  if (!trimmed || trimmed === LEGACY_DEFAULT_IMAGE_PROMPT_TEMPLATE) {
    return DEFAULT_IMAGE_PROMPT_TEMPLATE;
  }
  return trimmed;
}

/**
 * Extracts named entities, subjects, and key actors from news text.
 * Kept for backwards compatibility with callers/tests.
 */
export function extractKeyEntities(text: string): string[] {
  if (!text) return [];

  const cleanText = text.replace(/<[^>]*>/g, " ");
  const properNouns =
    cleanText.match(/\b[A-ZÀ-Ú][a-zà-ú]{2,}(?:\s+[A-ZÀ-Ú][a-zà-ú]{2,})*\b/g) ||
    [];

  const stopWords = new Set([
    "Segundo",
    "Após",
    "Para",
    "Como",
    "Com",
    "Durante",
    "Nesta",
    "Neste",
    "Entre",
    "Sobre",
    "Ainda",
    "Também",
    "De acordo",
    "O",
    "A",
    "Os",
    "As",
    "Um",
    "Uma",
    "Na",
    "No",
    "Por",
  ]);

  const unique = Array.from(
    new Set(properNouns.filter((n) => !stopWords.has(n) && n.length > 3))
  );

  return unique.slice(0, 4);
}

/**
 * Extracts a concise scene description and setting from news content.
 * Kept for backwards compatibility with callers/tests.
 */
export function extractSceneContext(
  title: string,
  summary?: string | null
): {
  context: string;
  scene: string;
} {
  const brief = buildFallbackVisualScene({ title, summary });
  return {
    context: `${brief.mainEvent}. ${brief.mainSubject} ${brief.action}`.trim(),
    scene: brief.setting,
  };
}

function clampPromptLength(prompt: string, maxChars: number): string {
  const normalized = prompt.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxChars) return normalized;

  const sliced = normalized.slice(0, maxChars);
  const lastPeriod = sliced.lastIndexOf(". ");
  if (lastPeriod > maxChars * 0.65) {
    return sliced.slice(0, lastPeriod + 1).trim();
  }

  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.65 ? sliced.slice(0, lastSpace) : sliced).trim();
}

/**
 * Stage 2: Builds a clean, single-scene English prompt from a structured VisualSceneBrief
 * and separates the visual style from the news semantics.
 */
export function assembleImagePromptFromBrief(
  brief: VisualSceneBrief,
  options: {
    style: ImageStyle;
    customStyle?: string;
    promptTemplate?: string;
  }
): string {
  const styleModifier =
    options.style === "CUSTOM"
      ? options.customStyle?.trim() || "editorial illustration style"
      : IMAGE_STYLE_DEFINITIONS[options.style]?.promptModifier ||
        IMAGE_STYLE_DEFINITIONS.REALISTIC.promptModifier;

  const template = resolveEffectivePromptTemplate(options.promptTemplate);
  const legacyContext = `${brief.mainEvent}. ${brief.mainSubject} ${brief.action}`.trim();

  let assembled = template
    .replace(/\{\{mainEvent\}\}/g, brief.mainEvent)
    .replace(/\{\{mainSubject\}\}/g, brief.mainSubject)
    .replace(/\{\{action\}\}/g, brief.action)
    .replace(/\{\{secondaryElements\}\}/g, brief.secondaryElements)
    .replace(/\{\{setting\}\}/g, brief.setting)
    .replace(/\{\{mood\}\}/g, brief.mood)
    .replace(/\{\{cameraFraming\}\}/g, brief.cameraFraming)
    .replace(/\{\{style\}\}/g, styleModifier)
    // Legacy template variable compatibility
    .replace(/\{\{title\}\}/g, brief.mainEvent)
    .replace(/\{\{characters\}\}/g, brief.mainSubject)
    .replace(/\{\{context\}\}/g, legacyContext)
    .replace(/\{\{scene\}\}/g, brief.setting);

  // Clean up punctuation artifacts when secondaryElements is empty
  assembled = assembled
    .replace(/,\s*(?:with|accompanied by)\s*\./gi, ".")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\.{2,}/g, ".")
    .replace(/\s+/g, " ")
    .trim();

  if (!/no text|no watermarks/i.test(assembled)) {
    assembled = `${assembled}${assembled.endsWith(".") ? "" : "."} ${QUALITY_TEXT_GUARD}`;
  }

  return clampPromptLength(assembled, MAX_FINAL_PROMPT_CHARS);
}

/**
 * Two-stage prompt builder:
 * 1) Stage 1 (`extractVisualSceneWithAI`) converts the Portuguese news article into a
 *    concrete, single-scene English visual brief (with deterministic fallback).
 * 2) Stage 2 (`assembleImagePromptFromBrief`) merges the brief with the chosen visual style
 *    without negative-prompt traps or raw proper-noun dumps.
 */
export async function buildImagePrompt(input: ImagePromptInput): Promise<string> {
  const effectiveTitle = input.title || input.originalTitle || "News Story";

  const brief: VisualSceneBrief = input.disableAiSceneDirector
    ? buildFallbackVisualScene({
        title: effectiveTitle,
        summary: input.summary,
        content: input.content,
      })
    : await extractVisualSceneWithAI({
        title: effectiveTitle,
        summary: input.summary,
        content: input.content,
        workspaceId: input.workspaceId,
        providerOverride: input.providerOverride,
      });

  return assembleImagePromptFromBrief(brief, {
    style: input.style,
    customStyle: input.customStyle,
    promptTemplate: input.promptTemplate,
  });
}
