import type { Metadata, Viewport } from "next";
import { Readex_Pro, Reem_Kufi, Unbounded } from "next/font/google";
import { Analytics } from "@/components/analytics/Analytics";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import { ToastProvider } from "@/components/ui/Toast";
import { measurementId } from "@/lib/analytics";
import { NOINDEX, indexingAllowed } from "@/lib/seo";
import "./globals.css";

const readex = Readex_Pro({
  variable: "--font-readex",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin"],
  weight: ["600", "700"],
});

// Logo Arabic only (فرصة). Amiri (hadith) is loaded by the homepage in M2.
const reemKufi = Reem_Kufi({
  variable: "--font-reem-kufi",
  subsets: ["arabic"],
  weight: ["700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Fursah House — Where founders and opportunities meet.",
    template: "%s · Fursah House",
  },
  description:
    "Fursah House is a Muslim-rooted home where founders share what they're building and people discover opportunities to connect, contribute, and grow together. Open to everyone.",
  applicationName: "Fursah House",
  // Installed to an iPhone home screen: the app's name under the icon, and a normal status bar.
  appleWebApp: { capable: true, title: "Fursah", statusBarStyle: "default" },
  openGraph: { siteName: "Fursah House", type: "website", locale: "en" },
  twitter: { card: "summary_large_image" },
  // Nothing is indexable until launch (ALLOW_INDEXING=true). Private routes are always noindex.
  robots: indexingAllowed() ? undefined : NOINDEX,
};

// Browser and installed-app chrome in the site's cream, matching the header.
export const viewport: Viewport = { themeColor: "#FBF5EA" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const gaId = measurementId();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${readex.variable} ${unbounded.variable} ${reemKufi.variable}`}
    >
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ToastProvider>
          {children}
          {gaId && <Analytics measurementId={gaId} />}
          <ServiceWorker />
          <InstallPrompt />
        </ToastProvider>
      </body>
    </html>
  );
}
