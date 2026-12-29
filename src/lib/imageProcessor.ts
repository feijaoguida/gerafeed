import sharp from "sharp";

const ALLOWED_IMAGE_FORMATS = new Set(["jpeg", "png", "webp"]);
export const MAX_UPLOAD_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
export const DEFAULT_MAX_IMAGE_WIDTH = 1280;
export const DEFAULT_IMAGE_TARGET_BYTES = 280 * 1024; // ~280 KB

export type OptimizedImageFormat = "webp" | "jpeg";

export interface OptimizeImageOptions {
  maxWidth?: number;
  targetBytes?: number;
  format?: OptimizedImageFormat;
  initialQuality?: number;
  minQuality?: number;
}

export interface OptimizedImageResult {
  buffer: Buffer;
  contentType: string;
  extension: string;
  width: number;
  height: number;
  format: OptimizedImageFormat;
  originalBytes: number;
  optimizedBytes: number;
}

export interface ValidatedUploadedImageResult {
  imageUrl: string;
  modifiedImageUrl: string | null;
  width: number;
  height: number;
  format: string;
}

/**
 * Escapes HTML special characters to prevent XSS in attributes and captions.
 */
export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface StrippedImageResult {
  buffer: Buffer;
  contentType: string;
  extension: string;
}

function inferMimeAndExtension(
  formatOrContentType?: string
): { contentType: string; extension: string } {
  const lower = (formatOrContentType || "").toLowerCase();
  if (lower.includes("png")) return { contentType: "image/png", extension: "png" };
  if (lower.includes("webp")) return { contentType: "image/webp", extension: "webp" };
  if (lower.includes("gif")) return { contentType: "image/gif", extension: "gif" };
  return { contentType: "image/jpeg", extension: "jpg" };
}

/**
 * Re-encodes raster images via sharp without calling .withMetadata(), stripping
 * EXIF, IPTC, XMP, and embedded AI prompt JSON blobs (e.g. Pollinations Sana/FLUX).
 */
export async function stripImageMetadata(
  inputBuffer: Buffer,
  preferredContentType?: string
): Promise<StrippedImageResult> {
  const fallback = inferMimeAndExtension(preferredContentType);
  if (!inputBuffer || inputBuffer.length === 0) {
    return { buffer: inputBuffer, ...fallback };
  }

  try {
    const metadata = await sharp(inputBuffer).metadata();
    const format = (metadata.format || "").toLowerCase();

    if (format === "png") {
      const cleanedBuffer = await sharp(inputBuffer).rotate().png().toBuffer();
      return { buffer: cleanedBuffer, contentType: "image/png", extension: "png" };
    }

    if (format === "webp") {
      const cleanedBuffer = await sharp(inputBuffer)
        .rotate()
        .webp({ quality: 88 })
        .toBuffer();
      return { buffer: cleanedBuffer, contentType: "image/webp", extension: "webp" };
    }

    if (format === "jpeg" || format === "jpg") {
      const cleanedBuffer = await sharp(inputBuffer)
        .rotate()
        .jpeg({ quality: 88 })
        .toBuffer();
      return { buffer: cleanedBuffer, contentType: "image/jpeg", extension: "jpg" };
    }

    return {
      buffer: inputBuffer,
      ...inferMimeAndExtension(format || preferredContentType),
    };
  } catch {
    return { buffer: inputBuffer, ...fallback };
  }
}

/**
 * Strips EXIF/IPTC/XMP metadata from a base64 Data URI image string.
 * Returns the original string safely if it is not a base64 image Data URI.
 */
export async function stripImageMetadataFromDataUri(dataUri: string): Promise<string> {
  if (!dataUri || typeof dataUri !== "string") return dataUri;
  const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return dataUri;

  try {
    const inputBuffer = Buffer.from(match[2], "base64");
    const cleaned = await stripImageMetadata(inputBuffer, match[1]);
    return `data:${cleaned.contentType};base64,${cleaned.buffer.toString("base64")}`;
  } catch {
    return dataUri;
  }
}

/**
 * Compresses, resizes, and strips EXIF/IPTC/XMP metadata from a raster image buffer
 * in memory using sharp (Vercel-safe). Uses adaptive quality steps to stay under targetBytes.
 */
export async function optimizeImageBuffer(
  inputBuffer: Buffer,
  options?: OptimizeImageOptions
): Promise<OptimizedImageResult> {
  const format: OptimizedImageFormat = options?.format || "webp";
  const maxWidth = options?.maxWidth || DEFAULT_MAX_IMAGE_WIDTH;
  const targetBytes = options?.targetBytes || DEFAULT_IMAGE_TARGET_BYTES;
  const initialQuality = options?.initialQuality ?? 82;
  const minQuality = options?.minQuality ?? 62;
  const originalBytes = inputBuffer.length;
  const contentType = format === "webp" ? "image/webp" : "image/jpeg";
  const extension = format === "webp" ? "webp" : "jpg";

  if (!inputBuffer || inputBuffer.length === 0) {
    return {
      buffer: inputBuffer,
      contentType,
      extension,
      width: 0,
      height: 0,
      format,
      originalBytes: 0,
      optimizedBytes: 0,
    };
  }

  const qualities = [initialQuality, initialQuality - 10, initialQuality - 20]
    .map((q) => Math.max(minQuality, Math.min(95, q)))
    .filter((q, idx, arr) => arr.indexOf(q) === idx);

  let bestResult: { data: Buffer; info: { width: number; height: number } } | null = null;

  for (const quality of qualities) {
    const pipeline = sharp(inputBuffer)
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true });

    const encoded =
      format === "webp"
        ? pipeline.webp({ quality, effort: 4, smartSubsample: true })
        : pipeline.jpeg({ quality, mozjpeg: true, progressive: true });

    const result = await encoded.toBuffer({ resolveWithObject: true });
    bestResult = result;

    if (result.data.length <= targetBytes) {
      break;
    }
  }

  const finalResult = bestResult!;
  return {
    buffer: finalResult.data,
    contentType,
    extension,
    width: finalResult.info.width,
    height: finalResult.info.height,
    format,
    originalBytes,
    optimizedBytes: finalResult.data.length,
  };
}

/**
 * Optimizes a base64 Data URI image (resize + metadata stripping + adaptive WebP/JPEG compression).
 * Returns the original string safely if it is not a base64 raster image Data URI.
 */
export async function optimizeImageDataUri(
  dataUri: string,
  options?: OptimizeImageOptions
): Promise<string> {
  if (!dataUri || typeof dataUri !== "string") return dataUri;
  const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return dataUri;

  const mime = match[1].toLowerCase();
  // Preserve GIFs (potentially animated)
  if (mime.includes("gif")) {
    return dataUri;
  }

  try {
    const inputBuffer = Buffer.from(match[2], "base64");
    const optimized = await optimizeImageBuffer(inputBuffer, options);
    return `data:${optimized.contentType};base64,${optimized.buffer.toString("base64")}`;
  } catch {
    return dataUri;
  }
}

/**
 * Validates image binary buffer magic bytes/structure via sharp, strips metadata (CDR),
 * resizes to safe dimensions, applies adaptive compression, and encodes as Data URI.
 */
export async function validateAndOptimizeUploadedImage(
  inputBuffer: Buffer,
  options?: {
    generateModified?: boolean;
    maxWidth?: number;
    format?: OptimizedImageFormat;
    targetBytes?: number;
  }
): Promise<ValidatedUploadedImageResult> {
  if (!inputBuffer || inputBuffer.length === 0) {
    throw new Error("Arquivo de imagem vazio.");
  }

  if (inputBuffer.length > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error("A imagem excede o limite máximo permitido de 8MB.");
  }

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(inputBuffer).metadata();
  } catch {
    throw new Error("Arquivo inválido: não foi possível reconhecer o formato binário da imagem.");
  }

  const format = (metadata.format || "").toLowerCase();
  if (!ALLOWED_IMAGE_FORMATS.has(format)) {
    throw new Error(
      "Formato de imagem não permitido. Envie apenas arquivos JPG, PNG ou WEBP."
    );
  }

  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width < 1 ||
    metadata.height < 1 ||
    metadata.width > 8000 ||
    metadata.height > 8000
  ) {
    throw new Error("Dimensões da imagem inválidas ou superiores ao limite de segurança (8000x8000px).");
  }

  const maxWidth = options?.maxWidth || DEFAULT_MAX_IMAGE_WIDTH;
  const outputFormat: OptimizedImageFormat = options?.format || "jpeg";
  const targetBytes = options?.targetBytes || DEFAULT_IMAGE_TARGET_BYTES;

  // Re-encode via sharp (strips EXIF/active metadata by default for CDR security)
  const optimizedMain = await optimizeImageBuffer(inputBuffer, {
    maxWidth,
    format: outputFormat,
    targetBytes,
  });

  const base64 = optimizedMain.buffer.toString("base64");
  const imageUrl = `data:${optimizedMain.contentType};base64,${base64}`;

  let modifiedImageUrl: string | null = null;
  if (options?.generateModified) {
    const flippedIntermediate = await sharp(optimizedMain.buffer)
      .flop()
      .modulate({
        brightness: 1.02,
        saturation: 1.05,
      })
      .toBuffer();
    const optimizedModified = await optimizeImageBuffer(flippedIntermediate, {
      maxWidth,
      format: outputFormat,
      targetBytes,
    });
    modifiedImageUrl = `data:${optimizedModified.contentType};base64,${optimizedModified.buffer.toString("base64")}`;
  }

  return {
    imageUrl,
    modifiedImageUrl,
    width: optimizedMain.width,
    height: optimizedMain.height,
    format: optimizedMain.format,
  };
}

/**
 * Downloads an image from imageUrl (or decodes a Data URI), applies horizontal flip (.flop())
 * and subtle contrast/color modulation, resizes/compresses to WebP, and returns the processed image
 * as a Data URI string (`data:image/webp;base64,...`).
 *
 * This approach works on serverless environments (Vercel) where the
 * filesystem is read-only at runtime.
 *
 * Returns the Data URI string or `null` if processing or downloading fails.
 */
export async function processAndStoreImage(
  imageUrl: string,
  _articleId: string
): Promise<string | null> {
  if (!imageUrl || typeof imageUrl !== "string" || !imageUrl.trim()) {
    return null;
  }

  const trimmed = imageUrl.trim();

  try {
    let inputBuffer: Buffer;

    if (trimmed.startsWith("data:image/")) {
      const match = trimmed.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,([\s\S]+)$/);
      if (!match || !match[1]) {
        return null;
      }
      inputBuffer = Buffer.from(match[1], "base64");
    } else {
      const response = await fetch(trimmed, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(10000), // 10s timeout
      });

      if (!response.ok) {
        console.warn(`Failed to fetch image from ${imageUrl}: HTTP ${response.status}`);
        return null;
      }

      const arrayBuffer = await response.arrayBuffer();
      inputBuffer = Buffer.from(arrayBuffer);
    }

    // Apply sharp transformations: orient, resize, horizontal flip (flop), and slight modulation
    const transformedIntermediate = await sharp(inputBuffer)
      .rotate()
      .resize({ width: DEFAULT_MAX_IMAGE_WIDTH, withoutEnlargement: true })
      .flop()
      .modulate({
        brightness: 1.02,
        saturation: 1.05,
      })
      .toBuffer();

    const optimized = await optimizeImageBuffer(transformedIntermediate, {
      format: "webp",
      maxWidth: DEFAULT_MAX_IMAGE_WIDTH,
      targetBytes: DEFAULT_IMAGE_TARGET_BYTES,
    });

    // Return as Data URI (works on both local and serverless environments)
    const base64 = optimized.buffer.toString("base64");
    return `data:${optimized.contentType};base64,${base64}`;
  } catch (error) {
    console.error(`Error processing image for article ${_articleId}:`, error);
    return null;
  }
}

/**
 * Builds a safe, semantic HTML figure block for an inline article image.
 */
export function buildInlineImageHtml(
  imageUrl: string,
  caption?: string | null,
  alt?: string | null
): string {
  const trimmedUrl = imageUrl.trim();
  const isSafeUrl =
    trimmedUrl.startsWith("data:image/") ||
    trimmedUrl.startsWith("https://") ||
    trimmedUrl.startsWith("http://") ||
    trimmedUrl.startsWith("/");

  if (!isSafeUrl) {
    throw new Error("URL de imagem inválida.");
  }

  const safeUrl = escapeHtmlText(trimmedUrl);
  const safeAlt = escapeHtmlText((alt || caption || "Imagem da matéria").trim());
  const safeCaption = caption?.trim() ? escapeHtmlText(caption.trim()) : "";

  return `<figure class="wp-block-image"><img src="${safeUrl}" alt="${safeAlt}" />${
    safeCaption ? `<figcaption>${safeCaption}</figcaption>` : ""
  }</figure>`;
}

/**
 * Distributes inline images across paragraph boundaries in an HTML article body.
 */
export function distributeImagesInHtmlContent(
  htmlContent: string,
  images: Array<{ imageUrl: string; caption?: string | null; alt?: string | null }>
): string {
  if (!images || images.length === 0) {
    return htmlContent;
  }

  const validFigures: string[] = [];
  for (const img of images) {
    if (img.imageUrl?.trim()) {
      try {
        validFigures.push(buildInlineImageHtml(img.imageUrl, img.caption, img.alt));
      } catch {
        // Ignore invalid image URLs
      }
    }
  }

  if (validFigures.length === 0) {
    return htmlContent;
  }

  // Split by closing </p> tags to insert between paragraphs without breaking HTML
  const paragraphEndRegex = /<\/p>/gi;
  const matches = Array.from(htmlContent.matchAll(paragraphEndRegex));

  if (matches.length === 0) {
    return `${htmlContent}\n\n${validFigures.join("\n\n")}`;
  }

  // Distribute evenly after paragraphs
  const totalParagraphs = matches.length;
  const step = Math.max(1, Math.floor(totalParagraphs / (validFigures.length + 1)));

  let result = "";
  let lastIndex = 0;
  let figureIdx = 0;

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const endOfP = (match.index ?? 0) + match[0].length;

    const shouldInsertHere =
      figureIdx < validFigures.length &&
      ((i + 1) % step === 0 || i === matches.length - 1);

    if (shouldInsertHere) {
      result += htmlContent.slice(lastIndex, endOfP);
      result += `\n\n${validFigures[figureIdx]}\n\n`;
      figureIdx++;
      lastIndex = endOfP;
    }
  }

  result += htmlContent.slice(lastIndex);

  // Append any remaining figures at the end
  while (figureIdx < validFigures.length) {
    result += `\n\n${validFigures[figureIdx]}`;
    figureIdx++;
  }

  return result.trim();
}
