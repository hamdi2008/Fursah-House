import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { getViewer } from "@/lib/viewer";

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader viewer={await getViewer()} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
