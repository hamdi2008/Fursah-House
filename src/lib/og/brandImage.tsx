import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Branded share image used for the homepage and as the fallback for public pages
// (no uploaded images exist in M2). Text comes only from public, published content.

export const OG_SIZE = { width: 1200, height: 630 };

const fontDir = join(process.cwd(), "node_modules/@fontsource");
const fonts = Promise.all([
  readFile(join(fontDir, "unbounded/files/unbounded-latin-700-normal.woff")),
  readFile(join(fontDir, "readex-pro/files/readex-pro-latin-400-normal.woff")),
  readFile(join(fontDir, "readex-pro/files/readex-pro-latin-600-normal.woff")),
]);

function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export async function brandImage({
  eyebrow,
  title,
  sub,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
}) {
  const [unbounded, readex, readexSemi] = await fonts;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#FBF5EA",
        color: "#1B1736",
        padding: "64px 72px 0",
        fontFamily: "Readex Pro",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <svg width="48" height="52" viewBox="0 0 64 70">
          <path d="M0 32A32 32 0 0 1 64 32H45A13 13 0 0 0 19 32Z" fill="#E5533D" />
          <rect x="0" y="36" width="19" height="16" rx="3" fill="#F6B43C" />
          <rect x="45" y="36" width="19" height="16" rx="3" fill="#3A4BDB" />
          <rect x="0" y="56" width="64" height="14" rx="3" fill="#1B1736" />
        </svg>
        <span style={{ fontFamily: "Unbounded", fontSize: 34 }}>Fursah House</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 1000 }}>
        {eyebrow && (
          <span
            style={{
              fontFamily: "Readex Pro Semi",
              fontSize: 26,
              letterSpacing: 2,
              textTransform: "uppercase",
              color: "#3D3858",
            }}
          >
            {eyebrow}
          </span>
        )}
        <span
          style={{
            fontFamily: "Unbounded",
            fontSize: title.length > 40 ? 58 : 70,
            lineHeight: 1.08,
            letterSpacing: -1.5,
          }}
        >
          {clip(title, 90)}
        </span>
        {sub && (
          <span style={{ fontSize: 30, lineHeight: 1.4, color: "#3D3858" }}>{clip(sub, 140)}</span>
        )}
      </div>
      <div style={{ display: "flex", height: 18, margin: "0 -72px" }}>
        {["#E5533D", "#F6B43C", "#3A4BDB", "#8FD3B6", "#F2A7C3"].map((c) => (
          <div key={c} style={{ flex: 1, background: c }} />
        ))}
      </div>
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: "Unbounded", data: unbounded, weight: 700, style: "normal" },
        { name: "Readex Pro", data: readex, weight: 400, style: "normal" },
        { name: "Readex Pro Semi", data: readexSemi, weight: 600, style: "normal" },
      ],
    },
  );
}
