import type { Metadata } from "next";
import { Amiri } from "next/font/google";
import { Explore } from "@/components/explore/Explore";
import { Hero, HowItWorks, Join, Why } from "@/components/home/HomeSections";
import { JsonLd } from "@/components/seo/JsonLd";
import { publicEnv } from "@/lib/env";
import { searchExplore } from "@/lib/data/explore";
import { parseExploreQuery } from "@/lib/explore";
import styles from "./home.module.css";

// Amiri is only used for the Arabic hadith on this page.
const amiri = Amiri({ subsets: ["arabic"], weight: ["400", "700"], display: "swap" });

// Filtered Explore URLs all point search engines at the homepage itself.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home({ searchParams }: PageProps<"/">) {
  const query = parseExploreQuery(await searchParams);
  const initial = await searchExplore(query).catch(() => null);
  const site = publicEnv().siteUrl;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": `${site}/#organization`,
              name: "Fursah House",
              url: `${site}/`,
              logo: `${site}/apple-icon.png`,
              email: "hello@fursahhouse.com",
            },
            {
              "@type": "WebSite",
              "@id": `${site}/#website`,
              name: "Fursah House",
              url: `${site}/`,
              publisher: { "@id": `${site}/#organization` },
            },
          ],
        }}
      />
      <Hero />
      <section id="explore" aria-labelledby="explore-h" className={styles.explore}>
        <Explore initialQuery={query} initial={initial} />
      </section>
      <HowItWorks />
      <Why amiriClass={amiri.className} />
      <Join />
    </>
  );
}
