// Published images live in the public "public-media" bucket at the same path as their draft.

export function publicMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base ? `${base}/storage/v1/object/public/public-media/${path}` : null;
}
