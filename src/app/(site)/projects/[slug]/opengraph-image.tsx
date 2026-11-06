import { getProjectBySlug } from "@/lib/data/public";
import { OG_SIZE, brandImage } from "@/lib/og/brandImage";

export const alt = "Fursah House";
export const size = OG_SIZE;
export const contentType = "image/png";

// Built from the public view only; anything not public gets the generic image.
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await getProjectBySlug(slug).catch(() => null);
  if (!r) return brandImage({ title: "Where founders and opportunities meet." });
  return brandImage({ eyebrow: "Business or project", title: r.name, sub: r.shortDescription });
}
