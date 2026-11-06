"use client";

import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { Building } from "./Building";
import { useReveal } from "./useReveal";
import styles from "./Home.module.css";

/* ------------------------------------------------------------------ Hero */

const HERO_WORDS = ["Where", "founders", "and", "opportunities", "meet."];

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-h">
      <div className={styles.heroText}>
        <h1 id="hero-h" className={styles.heroTitle}>
          {HERO_WORDS.map((w, i) => (
            <span key={w}>
              <span
                className={`${styles.word} ${w === "opportunities" ? styles.wordMark : ""}`}
                style={{ animationDelay: `${i * 90}ms` }}
              >
                {w}
              </span>
              {i < HERO_WORDS.length - 1 ? " " : ""}
            </span>
          ))}
        </h1>
        <p className={styles.heroLede}>
          A place where founders share what they&rsquo;re building and people discover opportunities
          to connect, contribute, and grow together.
        </p>
        <Link href="/join" className={`btn btn-primary ${styles.heroCta}`}>
          Join as a Founder{" "}
          <span aria-hidden="true" className={styles.arrowMove}>
            →
          </span>
        </Link>
      </div>
      <div className={styles.heroArt}>
        <div className={styles.buildingLarge}>
          <Building size="large" />
        </div>
        <div className={styles.buildingCompact}>
          <Building size="compact" />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ How it works */

const HOW = {
  founder: [
    ["Introduce yourself", "Add your name and a short bio."],
    ["Add what you’re building", "A business or project, an opportunity, or both."],
    ["Verify and publish", "Confirm your email and your page goes live."],
  ],
  visitor: [
    ["Browse freely", "Opportunities, founders and projects. No account needed."],
    ["Open what interests you", "Every listing has its own page with the full details."],
    ["Respond directly", "Use the email or link the founder provides."],
  ],
} as const;

const HOW_BLOCKS = {
  founder: [styles.blockInk, styles.blockCobalt, styles.blockCoral],
  visitor: [styles.blockYellow, styles.blockMint, styles.blockCoral],
};

export function HowItWorks() {
  const [mode, setMode] = useState<"founder" | "visitor">("founder");
  const [step, setStep] = useState(0);
  const [ref, shown] = useReveal<HTMLHeadingElement>();
  const steps = HOW[mode];

  function onStepKey(e: KeyboardEvent<HTMLOListElement>) {
    const next = e.key === "ArrowDown" ? step + 1 : e.key === "ArrowUp" ? step - 1 : null;
    if (next === null || next < 0 || next > 2) return;
    e.preventDefault();
    setStep(next);
    (e.currentTarget.querySelector(`[data-step="${next}"]`) as HTMLElement | null)?.focus();
  }

  return (
    <section id="how" className={styles.how} aria-labelledby="how-h">
      <div className={styles.howHead}>
        <h2
          id="how-h"
          ref={ref}
          className={`${styles.h2} ${styles.rise} ${shown ? styles.risen : ""}`}
        >
          How Fursah House{" "}
          <span className={`${styles.mark} ${styles.markMint} ${shown ? styles.marked : ""}`}>
            works
          </span>
        </h2>
        <div role="group" aria-label="Choose a perspective" className={styles.segment}>
          {(["founder", "visitor"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              className={`${styles.segmentBtn} ${mode === m ? (m === "founder" ? styles.segFounder : styles.segVisitor) : ""}`}
              onClick={() => {
                setMode(m);
                setStep(0);
              }}
            >
              {m === "founder" ? "I’m a founder" : "I’m exploring"}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.howGrid}>
        <ol
          aria-label={mode === "founder" ? "Steps for founders" : "Steps for visitors"}
          className={styles.howSteps}
          onKeyDown={onStepKey}
        >
          {steps.map(([title, desc], i) => (
            <li key={title}>
              <button
                type="button"
                data-step={i}
                aria-current={i === step ? "step" : undefined}
                className={`${styles.howStep} ${i === step ? styles.howStepOn : ""}`}
                onClick={() => setStep(i)}
                onFocus={() => setStep(i)}
              >
                <span aria-hidden="true" className={`${styles.howNum} ${HOW_BLOCKS[mode][i]}`}>
                  0{i + 1}
                </span>
                <span className={styles.howText}>
                  <span className={styles.howTitle}>{title}</span>
                  <span className={styles.howDesc}>{desc}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <HowStage mode={mode} step={step} />
      </div>
    </section>
  );
}

/** Decorative illustration that builds up with each step (hidden from assistive tech). */
function HowStage({ mode, step }: { mode: "founder" | "visitor"; step: number }) {
  const on = (n: number) => (step >= n ? styles.pieceOn : "");
  if (mode === "founder") {
    return (
      <div aria-hidden="true" className={`${styles.stage} ${styles.stageFounder}`}>
        <div className={styles.stageInner}>
          <div className={`${styles.badges} ${styles.piece} ${on(2)}`}>
            <span className={styles.badgeMint}>✓ Email verified</span>
            <span className={styles.badgeInk}>Published</span>
          </div>
          <div className={styles.slot}>
            <div className={`${styles.urlBar} ${styles.piece} ${on(2)}`}>
              fursahhouse.com/founders/<strong>your-name</strong>
            </div>
          </div>
          <div className={styles.slotRow}>
            <div className={styles.slotTile}>
              <div className={`${styles.tile} ${styles.tileCobalt} ${styles.piece} ${on(1)}`}>
                <strong>Business or project</strong>
                <span>Name, description and stage</span>
              </div>
            </div>
            <div className={styles.slotTile}>
              <div className={`${styles.tile} ${styles.tileCoral} ${styles.piece} ${on(1)}`}>
                <strong>Opportunity</strong>
                <span>What it is, what&rsquo;s involved, what someone gains</span>
              </div>
            </div>
          </div>
          <div className={`${styles.founderBar} ${styles.piece} ${styles.pieceOn}`}>
            <span className={styles.founderDot} />
            <span className={styles.founderBarText}>
              <strong>Your name</strong>
              <span>A short bio about you</span>
            </span>
            <span className={styles.founderTag}>Founder</span>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" className={`${styles.stage} ${styles.stageVisitor}`}>
      <div className={styles.stageInner}>
        <div className={`${styles.miniTabs} ${styles.piece} ${styles.pieceOn}`}>
          <span className={styles.miniTabOn}>Opportunities</span>
          <span>Founders</span>
          <span>Businesses</span>
        </div>
        <div className={`${styles.miniPage} ${styles.piece} ${on(1)}`}>
          <div className={styles.miniTags}>
            <span className={styles.miniCat}>Paid Work</span>
            <span className={styles.miniOpen}>Open</span>
          </div>
          <strong>Opportunity page</strong>
          <ol>
            <li>What is the opportunity?</li>
            <li>What does participation involve?</li>
            <li>What does someone receive or gain?</li>
          </ol>
        </div>
        <div className={`${styles.miniRespond} ${styles.piece} ${on(2)}`}>
          <span className={styles.miniRespondBtn}>Respond by email ↗</span>
          <span>Opens the founder&rsquo;s email or link</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Why */

const BARS = [
  {
    id: "founders",
    label: "Founders",
    text: "build businesses and invite others in.",
    cls: styles.barCream,
    left: true,
  },
  {
    id: "customers",
    label: "Customers",
    text: "discover and buy from founders’ businesses.",
    cls: styles.barYellow,
    left: false,
  },
  {
    id: "collaborators",
    label: "Collaborators",
    text: "contribute skills, expertise or work.",
    cls: styles.barCobalt,
    left: true,
  },
  {
    id: "partners",
    label: "Partners",
    text: "create opportunities that benefit both sides.",
    cls: styles.barMint,
    left: false,
  },
  {
    id: "supporters",
    label: "Supporters",
    text: "help with feedback, introductions and visibility.",
    cls: styles.barPink,
    left: true,
  },
  {
    id: "opportunity",
    label: "Opportunity",
    text: "is what opens up when every part supports the others.",
    cls: styles.barCoral,
    left: false,
  },
] as const;
const ROT = [-3, 2.5, -2, 3, -1.5, 2];
const DY = [6, -4, 8, -6, 4, 10];

export function Why({ amiriClass }: { amiriClass: string }) {
  const [ref, inView] = useReveal<HTMLDivElement>(0.35);
  const [hadithRef, hadithShown] = useReveal<HTMLElement>(0.2);
  const [choice, setChoice] = useState<"together" | "apart" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const together = choice ? choice === "together" : inView;
  const focus = hovered ?? selected;
  const caption = focus ? BARS.find((b) => b.id === focus)! : null;

  return (
    <section id="why" className={styles.why} aria-labelledby="why-h">
      <div className={styles.whyInner}>
        <div className={styles.whyGrid}>
          <div>
            <p className={styles.eyebrowYellow}>Why Fursah House exists</p>
            <h2
              id="why-h"
              className={`${styles.whyTitle} ${styles.rise} ${inView ? styles.risen : ""}`}
            >
              A building stands when{" "}
              <span className={together ? styles.everyPartOn : styles.everyPart}>every part</span>{" "}
              holds up the others.
            </h2>
            <p className={styles.whyBody}>
              Fursah means opportunity. Founders are the foundation. Customers, collaborators,
              partners and supporters each make what they build stronger, and when those parts hold
              together, opportunity opens up for everyone involved.
            </p>
            <p className={styles.motto}>Muslim-rooted. Open to everyone.</p>
          </div>
          <div ref={ref}>
            <div
              role="group"
              aria-label="Parts of Fursah House. Select one to see its role."
              className={styles.bars}
            >
              {BARS.map((b, i) => {
                const apart = together ? 0 : 1;
                const isSel = focus === b.id;
                const off = apart * 34;
                return (
                  <div key={b.id} className={styles.barRow}>
                    <button
                      type="button"
                      aria-pressed={selected === b.id}
                      aria-describedby="why-caption"
                      className={`${styles.bar} ${b.cls} ${b.left ? styles.barLeft : styles.barRight} ${isSel ? styles.barSel : ""} ${b.id === "opportunity" && !together ? styles.barFaded : ""}`}
                      style={{
                        transform: `translateX(${b.left ? -off : off}%) translateY(${DY[i] * apart + (isSel ? -3 : 0)}px) rotate(${ROT[i] * apart}deg)`,
                        ["--fade" as string]: b.id === "opportunity" && !together ? 0.3 : 1,
                      }}
                      onClick={() => setSelected((s) => (s === b.id ? null : b.id))}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(b.id)}
                      onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(null)}
                    >
                      {b.label}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className={styles.whyControls}>
              <button
                type="button"
                aria-pressed={together}
                className={styles.apartBtn}
                onClick={() => setChoice(together ? "apart" : "together")}
              >
                <span aria-hidden="true" className={styles.apartIcon}>
                  <span style={{ transform: together ? "translateX(4px)" : "translateX(-2px)" }} />
                  <span style={{ transform: together ? "translateX(-4px)" : "translateX(2px)" }} />
                </span>
                {together ? "Let go" : "Hold together"}
              </button>
              <p id="why-caption" aria-live="polite" className={styles.caption}>
                <strong>{caption ? caption.label : together ? "Together," : "Apart,"}</strong>{" "}
                {caption
                  ? caption.text
                  : together
                    ? "each part holds the others in place."
                    : "each part stands alone, and opportunity fades."}
              </p>
            </div>
          </div>
        </div>

        <figure
          ref={hadithRef}
          className={`${styles.hadith} ${hadithShown ? styles.hadithOn : ""}`}
        >
          <div lang="en">
            <p className={styles.eyebrowYellow}>Narrated Abu Musa:</p>
            <blockquote className={styles.hadithEn}>
              The Prophet (ﷺ) said,{" "}
              <span className={styles.hadithKey}>
                &quot;A believer to another believer is like a building whose different parts
                enforce each other.&quot;
              </span>{" "}
              The Prophet (ﷺ) then{" "}
              <span
                className={`${styles.interlace} ${together && hadithShown ? styles.interlaceOn : ""}`}
              >
                clasped his hands with the fingers interlaced
              </span>{" "}
              (while saying that).
            </blockquote>
          </div>
          <p lang="ar" dir="rtl" className={`${styles.hadithAr} ${amiriClass}`}>
            حَدَّثَنَا مُحَمَّدُ بْنُ الْعَلاَءِ، حَدَّثَنَا أَبُو أُسَامَةَ، عَنْ بُرَيْدٍ، عَنْ
            أَبِي بُرْدَةَ، عَنْ أَبِي مُوسَى ـ رضى الله عنه ـ عَنِ النَّبِيِّ صلى الله عليه وسلم
            قَالَ &quot;{" "}
            <span className={styles.hadithArKey}>
              الْمُؤْمِنُ لِلْمُؤْمِنِ كَالْبُنْيَانِ يَشُدُّ بَعْضُهُ بَعْضًا
            </span>{" "}
            &quot;. <span className={styles.hadithArKey}>وَشَبَّكَ بَيْنَ أَصَابِعِهِ</span>.
          </p>
          <figcaption className={styles.hadithCite}>
            <span aria-hidden="true" className={styles.citeLine} />
            Sahih al-Bukhari 2446
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Join */

const STARTS = [
  { id: "idea", label: "An idea", color: "var(--yellow)", line: "Ideas are welcome here." },
  {
    id: "early",
    label: "An early project",
    color: "var(--mint)",
    line: "Early projects are welcome here.",
  },
  {
    id: "biz",
    label: "An established business",
    color: "var(--pink)",
    line: "Established businesses are welcome here.",
  },
];

export function Join() {
  const [start, setStart] = useState<string | null>(null);
  // The door opens with a tap, click or Enter on it, or by choosing where you're starting from.
  // (Not on hover: on touch screens a hover ends as the finger lifts, and a click would undo it.)
  const [doorOpen, setDoorOpen] = useState(false);
  const [ref, shown] = useReveal<HTMLHeadingElement>();
  const open = doorOpen || !!start;
  const line = STARTS.find((s) => s.id === start)?.line ?? "Every stage is welcome.";

  return (
    <section id="join" className={styles.join} aria-labelledby="join-h">
      <div className={styles.joinText}>
        <h2
          id="join-h"
          ref={ref}
          className={`${styles.joinTitle} ${styles.rise} ${shown ? styles.risen : ""}`}
        >
          Bring what you&rsquo;re{" "}
          <span className={`${styles.mark} ${styles.markYellow} ${shown ? styles.marked : ""}`}>
            building
          </span>
          .
        </h2>
        <p className={styles.joinLede}>
          Share it, and the opportunities around it, with people ready to take part.
        </p>
        <p className={styles.joinLabel}>Wherever you&rsquo;re starting from</p>
        <div role="group" aria-label="Where you’re starting from" className={styles.starts}>
          {STARTS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={start === s.id}
              className={`${styles.startChip} ${start === s.id ? styles.startOn : ""}`}
              onClick={() => setStart((cur) => (cur === s.id ? null : s.id))}
            >
              <span
                aria-hidden="true"
                className={styles.startDot}
                style={{ background: s.color }}
              />
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.doorWrap}>
        <div className={styles.doorArch}>
          <div className={styles.doorway}>
            <div className={styles.doorContent}>
              <span lang="ar" dir="rtl" aria-hidden="true" className={styles.doorArabic}>
                فرصة
              </span>
              <span aria-live="polite" className={styles.doorLine}>
                {line}
              </span>
            </div>
            <div
              aria-hidden="true"
              className={`${styles.leaf} ${styles.leafL}`}
              style={{ transform: open ? "translateX(-100%)" : "translateX(0)" }}
            />
            <div
              aria-hidden="true"
              className={`${styles.leaf} ${styles.leafR}`}
              style={{ transform: open ? "translateX(100%)" : "translateX(0)" }}
            />
            <button
              type="button"
              aria-pressed={open}
              className={styles.doorKnock}
              onClick={() => {
                setDoorOpen(!open);
                if (open) setStart(null);
              }}
            >
              <span className="visually-hidden">Open the door</span>
            </button>
            <div className={styles.doorCtaRow}>
              <Link href="/join" className={`btn btn-primary ${styles.doorCta}`}>
                Join as a Founder{" "}
                <span aria-hidden="true" className={styles.arrowMove}>
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
