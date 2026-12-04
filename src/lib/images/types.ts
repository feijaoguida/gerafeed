/**
 * Contracts and types for Image Strategy and AI Image Generation (Phase 33).
 */

export type ImageStrategy = "ORIGINAL" | "MODIFIED" | "AI_GENERATED";

export type ImageStyle =
  | "REALISTIC"
  | "CARTOON"
  | "DRAWING"
  | "SATIRICAL_CARTOON"
  | "CUSTOM";

export type ImageAspectRatio = "16:9" | "1:1";

export type ImageProviderType =
  | "openai"
  | "gemini"
  | "openrouter"
  | "huggingface"
  | "pollinations";

export interface ImageSettingsStored {
  defaultStrategy: ImageStrategy;
  imageStyle: ImageStyle;
  customImageStyle?: string;
  imagePromptTemplate?: string;
  imageProvider?: ImageProviderType;
  useSameKeyAsTextAi: boolean;
  customApiKey?: string;
  customModel?: string;
}

export const LEGACY_DEFAULT_IMAGE_PROMPT_TEMPLATE =
  "Create an image illustrating the following news event: {{title}}. Key subjects/characters: {{characters}}. Scene and context: {{context}}. Setting: {{scene}}. Visual style: {{style}}.";

export const DEFAULT_IMAGE_PROMPT_TEMPLATE =
  "Single horizontal 16:9 editorial scene depicting {{mainEvent}}. Main focal subject: {{mainSubject}} {{action}}, with {{secondaryElements}}. Setting: {{setting}}. Atmosphere: {{mood}}. Composition: {{cameraFraming}}, balanced framing with clear focal point, natural anatomy and clean unbranded surfaces. Visual style: {{style}}.";

export const DEFAULT_IMAGE_SETTINGS: ImageSettingsStored = {
  defaultStrategy: "ORIGINAL",
  imageStyle: "REALISTIC",
  customImageStyle: "",
  imagePromptTemplate: DEFAULT_IMAGE_PROMPT_TEMPLATE,
  useSameKeyAsTextAi: true,
};

export const IMAGE_STYLE_DEFINITIONS: Record<
  ImageStyle,
  { label: string; description: string; promptModifier: string }
> = {
  REALISTIC: {
    label: "Realista / Fotojornalismo",
    description: "Estilo fotográfico realista, iluminação natural de imprensa e alta definição.",
    promptModifier:
      "authentic editorial photojournalism, natural documentary lighting, 35mm DSLR photography, shallow depth of field, candid moment, natural skin tones and realistic textures",
  },
  CARTOON: {
    label: "Cartoon / 3D",
    description: "Estilo animação 3D moderna, personagens expressivos e cores vibrantes.",
    promptModifier:
      "high-quality modern 3D animated film illustration, expressive stylized characters, soft rounded shapes, detailed smooth textures, warm cinematic lighting, vibrant colors, polished family-friendly editorial 3D look",
  },
  DRAWING: {
    label: "Desenho / Ilustração",
    description: "Ilustração editorial artística, traços estilizados e paleta sofisticada.",
    promptModifier:
      "sophisticated 2D editorial illustration, clean expressive hand-drawn linework, subtle paper texture, cohesive modern color palette, magazine feature artwork",
  },
  SATIRICAL_CARTOON: {
    label: "Sátira Cartoon / Charge",
    description: "Charge humorística e caricatura editorial satírica para jornais e revistas.",
    promptModifier:
      "editorial newspaper cartoon illustration, witty visual storytelling, expressive stylized characters, bold ink outlines, vibrant watercolor wash",
  },
  CUSTOM: {
    label: "Personalizado",
    description: "Defina livremente o estilo visual no campo de prompt customizado.",
    promptModifier: "",
  },
};

export interface GenerateImageInput {
  prompt: string;
  articleId?: string;
  workspaceId: string;
  style?: ImageStyle;
  customStyle?: string;
  originalImageUrl?: string | null;
  aspectRatio?: ImageAspectRatio;
}

export interface GeneratedImageResult {
  imageUrl: string; // Base64 Data URI or permanent URL
  promptUsed: string;
  provider: string;
  model: string;
}

export interface ImageCredentialsResolved {
  provider: ImageProviderType;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  isInheritedFromTextAi: boolean;
  inheritedTextProvider?: string;
}

export interface ImageGeneratorProvider {
  name: string;
  defaultModel: string;
  generateImage(
    prompt: string,
    options?: { model?: string; aspectRatio?: ImageAspectRatio }
  ): Promise<{ imageUrl: string; model: string }>;
}

