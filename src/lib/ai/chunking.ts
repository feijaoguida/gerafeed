export interface SemanticChunk {
  chunkIndex: number;
  startTime: string | null;
  endTime: string | null;
  content: string;
  tokenCount: number;
  charLength: number;
}

export interface SemanticChunkingOptions {
  targetTokens?: number;
  maxTokens?: number;
  overlapTokens?: number;
}

const DEFAULT_TARGET_TOKENS = 1500;
const DEFAULT_MAX_TOKENS = 2000;
const DEFAULT_OVERLAP_TOKENS = 150;
const CHARS_PER_TOKEN_ESTIMATE = 4;

const TIMESTAMP_REGEX = /\b(?:\d{1,2}:)?\d{1,2}:\d{2}\b/g;

/**
 * Estimates LLM token count conservatively (~4 characters per token for Portuguese/English prose).
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN_ESTIMATE);
}

/**
 * Normalizes redundant horizontal spacing and excessive blank lines while preserving speakers,
 * timestamps, and exact factual content of the source transcript.
 */
export function prepareTranscriptForChunking(rawText: string): string {
  return rawText
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitLongUnitIntoSentences(unit: string, maxChars: number): string[] {
  if (unit.length <= maxChars) return [unit];

  const sentences = unit
    .split(/(?<=[.!?])\s+(?=[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ0-9[\("“])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    // Hard word-boundary split as final safety net for unpunctuated auto-captions
    const words = unit.split(/\s+/).filter(Boolean);
    const pieces: string[] = [];
    let current = "";
    for (const w of words) {
      if (current && current.length + 1 + w.length > maxChars) {
        pieces.push(current);
        current = w;
      } else {
        current = current ? `${current} ${w}` : w;
      }
    }
    if (current) pieces.push(current);
    return pieces;
  }

  const packed: string[] = [];
  let buffer = "";
  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (buffer) {
        packed.push(buffer);
        buffer = "";
      }
      packed.push(...splitLongUnitIntoSentences(sentence, maxChars));
      continue;
    }

    if (buffer && buffer.length + 1 + sentence.length > maxChars) {
      packed.push(buffer);
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer} ${sentence}` : sentence;
    }
  }
  if (buffer) packed.push(buffer);
  return packed;
}

function buildOverlapTail(previousText: string, overlapChars: number): string {
  if (overlapChars <= 0 || !previousText) return "";
  const tail = previousText.slice(-overlapChars);
  const firstSpace = tail.indexOf(" ");
  if (firstSpace > 0 && firstSpace < tail.length - 20) {
    return tail.slice(firstSpace + 1).trim();
  }
  return tail.trim();
}

function extractBoundaryTimestamps(text: string): {
  startTime: string | null;
  endTime: string | null;
} {
  const matches = text.match(TIMESTAMP_REGEX);
  if (!matches || matches.length === 0) {
    return { startTime: null, endTime: null };
  }
  return {
    startTime: matches[0] || null,
    endTime: matches[matches.length - 1] || null,
  };
}

/**
 * Splits long transcripts or documents into semantically coherent, overlapping chunks
 * prioritizing paragraph breaks, speaker turns, timestamps, and sentence boundaries.
 */
export function splitTranscriptSemantically(
  rawText: string,
  options?: SemanticChunkingOptions
): SemanticChunk[] {
  const prepared = prepareTranscriptForChunking(rawText);
  if (!prepared) return [];

  const targetTokens = options?.targetTokens ?? DEFAULT_TARGET_TOKENS;
  const maxTokens = options?.maxTokens ?? DEFAULT_MAX_TOKENS;
  const overlapTokens = options?.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;

  const targetChars = targetTokens * CHARS_PER_TOKEN_ESTIMATE;
  const maxChars = maxTokens * CHARS_PER_TOKEN_ESTIMATE;
  const overlapChars = overlapTokens * CHARS_PER_TOKEN_ESTIMATE;

  if (prepared.length <= maxChars) {
    const times = extractBoundaryTimestamps(prepared);
    return [
      {
        chunkIndex: 0,
        startTime: times.startTime,
        endTime: times.endTime,
        content: prepared,
        tokenCount: estimateTokens(prepared),
        charLength: prepared.length,
      },
    ];
  }

  // Segment first by double newlines, speaker turns, or timestamp lines
  const rawUnits = prepared
    .split(/\n{2,}|(?=\n(?:\[?\d{1,2}:\d{2}|\*\*[^*\n]+:\*\*|[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ][\w\s]{1,25}:))/g)
    .map((u) => u.trim())
    .filter(Boolean);

  const semanticUnits: string[] = [];
  for (const unit of rawUnits) {
    if (unit.length > targetChars) {
      semanticUnits.push(...splitLongUnitIntoSentences(unit, targetChars));
    } else {
      semanticUnits.push(unit);
    }
  }

  const rawChunks: string[] = [];
  let currentParts: string[] = [];
  let currentLength = 0;

  for (const unit of semanticUnits) {
    const projected = currentLength + (currentParts.length > 0 ? 2 : 0) + unit.length;
    if (currentParts.length > 0 && projected > targetChars) {
      const finalized = currentParts.join("\n\n").trim();
      rawChunks.push(finalized);

      const overlapPrefix = buildOverlapTail(finalized, overlapChars);
      currentParts = overlapPrefix ? [overlapPrefix, unit] : [unit];
      currentLength = currentParts.join("\n\n").length;
    } else {
      currentParts.push(unit);
      currentLength = projected;
    }
  }

  if (currentParts.length > 0) {
    const tailChunk = currentParts.join("\n\n").trim();
    if (tailChunk) {
      rawChunks.push(tailChunk);
    }
  }

  return rawChunks.map((content, chunkIndex) => {
    const times = extractBoundaryTimestamps(content);
    return {
      chunkIndex,
      startTime: times.startTime,
      endTime: times.endTime,
      content,
      tokenCount: estimateTokens(content),
      charLength: content.length,
    };
  });
}

