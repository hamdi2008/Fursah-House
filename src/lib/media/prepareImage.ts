// Runs in the browser before an image is uploaded. Phone photos are often 3–12 MB and some
// (iPhone HEIC/HEIF) aren't formats the server accepts, so anything the browser can decode is
// scaled down and re-encoded as JPEG here. The server still checks and re-encodes every upload.

/** Largest file sent: leaves room under the 4 MB Server Action limit (next.config.ts). */
export const UPLOAD_LIMIT = 3.5 * 1024 * 1024;
/** Larger than the 512px square the server keeps, so there's room to crop. */
const MAX_SIDE = 1600;
/** Small files in a format the server accepts are sent as they are. */
const SEND_AS_IS = 900 * 1024;
const SERVER_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type Prepared = { ok: true; file: Blob } | { ok: false; message: string };

export const IMAGE_MESSAGES = {
  unsupported:
    "We couldn’t read that image. Choose a JPEG, PNG or WebP photo (on iPhone, any photo from your library works).",
  tooLarge: "That image is too large and we couldn’t make it smaller. Choose a smaller one.",
  failed: "We couldn’t upload that. Check your connection and try again.",
};

function isHeic(file: File) {
  return /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

export async function prepareImage(file: File): Promise<Prepared> {
  if (SERVER_TYPES.has(file.type) && file.size <= SEND_AS_IS) return { ok: true, file };
  if (file.type && !file.type.startsWith("image/") && !isHeic(file))
    return { ok: false, message: IMAGE_MESSAGES.unsupported };

  try {
    const { source, width, height, done } = await decode(file);
    try {
      const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      // JPEG has no transparency; give transparent PNGs a light background, not black.
      ctx.fillStyle = "#FBF5EA";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
      if (blob && blob.size <= UPLOAD_LIMIT) return { ok: true, file: blob };
    } finally {
      done();
    }
  } catch {
    // The browser can't decode it (for example HEIC outside Safari). Fall through.
  }
  if (SERVER_TYPES.has(file.type) && file.size <= UPLOAD_LIMIT) return { ok: true, file };
  if (isHeic(file) || !SERVER_TYPES.has(file.type))
    return { ok: false, message: IMAGE_MESSAGES.unsupported };
  return { ok: false, message: IMAGE_MESSAGES.tooLarge };
}

/**
 * Decodes with createImageBitmap, or an <img> where that isn't available (older Safari). Both
 * apply the photo's EXIF rotation, and drawing to a canvas afterwards drops all metadata.
 */
async function decode(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  done: () => void;
}> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      done: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return {
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        done: () => URL.revokeObjectURL(url),
      };
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
  }
}
