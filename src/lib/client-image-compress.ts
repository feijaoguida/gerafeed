"use client";

const COMPRESSIBLE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const DEFAULT_MAX_WIDTH = 1600;
const DEFAULT_MAX_BYTES = 1.5 * 1024 * 1024; // 1.5 MB threshold
const DEFAULT_QUALITY = 0.82;

export interface ClientImageCompressOptions {
  maxWidth?: number;
  maxBytes?: number;
  quality?: number;
}

/**
 * Lightweight browser-side pre-compression using <canvas> before uploading to /api/images/upload.
 * Prevents large smartphone photos (4-10 MB) from hitting Vercel's 4.5 MB Serverless Function request limit.
 * Falls back safely to the original file if compression isn't needed, isn't supported, or doesn't shrink the file.
 */
export async function compressImageFileForUpload(
  file: File,
  options?: ClientImageCompressOptions
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  const maxWidth = options?.maxWidth ?? DEFAULT_MAX_WIDTH;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const quality = options?.quality ?? DEFAULT_QUALITY;

  const mime = (file.type || "").toLowerCase();
  if (!COMPRESSIBLE_MIME_TYPES.has(mime) || file.size <= maxBytes) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Falha ao carregar imagem para pré-compressão."));
        el.src = objectUrl;
      });

      const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
      const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
      const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      let blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", quality)
      );
      let outputType = "image/webp";
      let outputExt = ".webp";

      if (!blob) {
        blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality)
        );
        outputType = "image/jpeg";
        outputExt = ".jpg";
      }

      if (!blob || blob.size >= file.size) {
        return file;
      }

      const baseName = file.name.replace(/\.[^/.]+$/, "") || "upload";
      return new File([blob], `${baseName}${outputExt}`, {
        type: outputType,
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}

