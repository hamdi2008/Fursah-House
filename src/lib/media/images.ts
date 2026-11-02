import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED = new Set(["jpeg", "png", "webp"]);

export type ImageError = "too_large" | "not_an_image" | "failed";

/**
 * Decodes the upload (the real format is checked, not the file name), applies EXIF rotation,
 * crops to a square and re-encodes as WebP. Re-encoding drops all metadata, including location.
 */
export async function normaliseImage(input: ArrayBuffer | Buffer): Promise<Buffer | ImageError> {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  if (buf.byteLength > MAX_UPLOAD_BYTES) return "too_large";
  try {
    const meta = await sharp(buf, { limitInputPixels: 40_000_000 }).metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) return "not_an_image";
    return await sharp(buf, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(512, 512, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return "not_an_image";
  }
}

/** Stores a normalised image in the founder's private drafts folder and returns its path. */
export async function storeDraftImage(userId: string, image: Buffer): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const path = `${userId}/${randomUUID()}.webp`;
  const { error } = await supabase.storage
    .from("drafts")
    .upload(path, image, { contentType: "image/webp" });
  return error ? null : path;
}

export async function signedDraftUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.storage.from("drafts").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/**
 * Before publishing: copy the founder's draft image (read with their own session, so only their
 * files) into the public bucket, re-encoding again in case it was uploaded around our action.
 */
export async function publishDraftImage(path: string | null): Promise<boolean> {
  if (!path) return true;
  const supabase = await createSupabaseServerClient();
  const { data: file, error } = await supabase.storage.from("drafts").download(path);
  if (error || !file) return false;
  const clean = await normaliseImage(await file.arrayBuffer());
  if (typeof clean === "string") return false;
  const writer = createSupabaseServiceClient();
  const { error: upErr } = await writer.storage
    .from("public-media")
    .upload(path, clean, { contentType: "image/webp", upsert: true });
  return !upErr;
}
