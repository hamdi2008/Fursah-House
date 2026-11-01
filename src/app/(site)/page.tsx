import Link from "next/link";
import { Explore, parseTab } from "@/components/public/Explore";
import styles from "./page.module.css";

// The interactive building, hadith, How/Why sections and final CTA arrive in M2.
export default async function Home({ searchParams }: PageProps<"/">) {
  const { tab } = await searchParams;
  return (
    <>
      <section className={styles.hero} aria-labelledby="hero-title">
        <h1 id="hero-title" className={styles.title}>
          Where founders and <span className={styles.highlight}>opportunities</span> meet.
        </h1>
        <p className={styles.lede}>
          A place where founders share what they&rsquo;re building and people discover opportunities
          to connect, contribute, and grow together.
        </p>
        <Link href="/join" className="btn btn-primary">
          Join as a Founder
        </Link>
      </section>
      <Explore tab={parseTab(tab)} />
    </>
  );
}
