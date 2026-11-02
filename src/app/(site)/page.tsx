import type { Metadata } from "next";
import { Amiri } from "next/font/google";
import { Explore } from "@/components/explore/Explore";
import { Hero, HowItWorks, Join, Why } from "@/components/home/HomeSections";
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
  return (
    <>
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
