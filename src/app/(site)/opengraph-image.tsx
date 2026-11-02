import { OG_SIZE, brandImage } from "@/lib/og/brandImage";

export const alt = "Fursah House — Where founders and opportunities meet.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return brandImage({
    title: "Where founders and opportunities meet.",
    sub: "Founders share what they're building. People discover opportunities to connect, contribute, and grow together.",
  });
}
