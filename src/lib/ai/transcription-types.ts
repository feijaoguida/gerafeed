export type TranscriptionProviderType =
  | "openai"
  | "groq"
  | "gemini"
  | "openrouter";

export interface TranscriptionSettingsStored {
  useSameKeyAsTextAi?: boolean;
  provider?: TranscriptionProviderType;
  customApiKey?: string;
  customModel?: string;
  supadataApiKey?: string;
}

export const VALID_TRANSCRIPTION_PROVIDERS: TranscriptionProviderType[] = [
  "openai",
  "groq",
  "gemini",
  "openrouter",
];

export const DEFAULT_TRANSCRIPTION_MODELS: Record<
  TranscriptionProviderType,
  string
> = {
  groq: "whisper-large-v3-turbo",
  gemini: "gemini-2.5-flash",
  openai: "whisper-1",
  openrouter: "google/gemini-2.5-flash",
};

