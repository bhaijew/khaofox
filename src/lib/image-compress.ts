export type ImageCompressionPreset = "logo" | "banner" | "menu" | "proof";

interface PresetConfig {
  maxWidth: number;
  maxHeight: number;
  targetBytes: number;
  initialQuality: number;
  minQuality: number;
  preserveTransparency: boolean;
}

const PRESETS: Record<ImageCompressionPreset, PresetConfig> = {
  logo: {
    maxWidth: 420,
    maxHeight: 420,
    targetBytes: 48 * 1024,
    initialQuality: 0.85,
    minQuality: 0.58,
    preserveTransparency: true,
  },
  banner: {
    maxWidth: 1200,
    maxHeight: 675,
    targetBytes: 95 * 1024,
    initialQuality: 0.82,
    minQuality: 0.55,
    preserveTransparency: false,
  },
  menu: {
    maxWidth: 720,
    maxHeight: 720,
    targetBytes: 65 * 1024,
    initialQuality: 0.82,
    minQuality: 0.55,
    preserveTransparency: false,
  },
  proof: {
    maxWidth: 1080,
    maxHeight: 1400,
    targetBytes: 180 * 1024,
    initialQuality: 0.8,
    minQuality: 0.55,
    preserveTransparency: false,
  },
};

export interface CompressedImageResult {
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((b64Len * 3) / 4);
}

let cachedWebpSupport: boolean | null = null;
function supportsWebpEncode(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 2;
    cachedWebpSupport = c.toDataURL("image/webp", 0.8).startsWith("data:image/webp");
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

export function formatKbLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Automatically resizes and compresses uploaded logo, banner, dish, or proof images
 * in the browser before upload so saves are instant and pages stay fast on 3G/4G.
 */
export function compressImageFile(
  file: File,
  preset: ImageCompressionPreset = "menu"
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      reject(new Error("Please upload a PNG, JPG, or WebP image."));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error("Image must be smaller than 15 MB."));
      return;
    }

    const cfg = PRESETS[preset];
    const reader = new FileReader();

    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawUrl) {
        reject(new Error("Failed to read image."));
        return;
      }

      const img = new window.Image();
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;

        // Keep small already-tiny images as-is if within dimensions & budget
        if (
          w <= cfg.maxWidth &&
          h <= cfg.maxHeight &&
          file.size <= cfg.targetBytes
        ) {
          resolve({
            dataUrl: rawUrl,
            originalBytes: file.size,
            compressedBytes: file.size,
            width: w,
            height: h,
          });
          return;
        }

        const scale = Math.min(1, cfg.maxWidth / w, cfg.maxHeight / h);
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            dataUrl: rawUrl,
            originalBytes: file.size,
            compressedBytes: file.size,
            width: img.width,
            height: img.height,
          });
          return;
        }

        const useWebp = supportsWebpEncode();
        const wantAlpha = cfg.preserveTransparency && file.type === "image/png";
        const outMime = useWebp
          ? "image/webp"
          : wantAlpha
          ? "image/png"
          : "image/jpeg";

        if (outMime === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);

        let quality = cfg.initialQuality;
        let bestUrl = canvas.toDataURL(outMime, quality);
        let bestBytes = estimateDataUrlBytes(bestUrl);

        // Iteratively step down quality until under targetBytes or minQuality
        while (
          bestBytes > cfg.targetBytes &&
          quality > cfg.minQuality &&
          outMime !== "image/png"
        ) {
          quality = Math.max(cfg.minQuality, Number((quality - 0.08).toFixed(2)));
          bestUrl = canvas.toDataURL(outMime, quality);
          bestBytes = estimateDataUrlBytes(bestUrl);
        }

        // If still larger than 2x target (e.g. very detailed photo), downscale 20% once more
        if (bestBytes > cfg.targetBytes * 1.8 && outMime !== "image/png") {
          const w2 = Math.max(240, Math.round(w * 0.8));
          const h2 = Math.max(240, Math.round(h * 0.8));
          canvas.width = w2;
          canvas.height = h2;
          if (outMime === "image/jpeg") {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, w2, h2);
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, w2, h2);
          const smallerUrl = canvas.toDataURL(outMime, cfg.minQuality);
          const smallerBytes = estimateDataUrlBytes(smallerUrl);
          if (smallerBytes < bestBytes) {
            bestUrl = smallerUrl;
            bestBytes = smallerBytes;
            w = w2;
            h = h2;
          }
        }

        // Never return a larger result than the original file if dimensions didn't exceed max
        if (bestBytes >= file.size && img.width <= cfg.maxWidth && img.height <= cfg.maxHeight) {
          resolve({
            dataUrl: rawUrl,
            originalBytes: file.size,
            compressedBytes: file.size,
            width: img.width,
            height: img.height,
          });
          return;
        }

        resolve({
          dataUrl: bestUrl,
          originalBytes: file.size,
          compressedBytes: bestBytes,
          width: w,
          height: h,
        });
      };

      img.onerror = () => reject(new Error("Could not decode image file."));
      img.src = rawUrl;
    };

    reader.onerror = () => reject(new Error("Failed to read image."));
    reader.readAsDataURL(file);
  });
}
