"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./Building.module.css";

// Port of the approved "Fursah Building v3": assembles once on first view, each part can be
// hovered, tapped or focused to show its role in the doorway, neighbours lean towards the
// selection, and arrow keys move between parts. Reduced motion shows the final state.

type PartId = "founders" | "collaborators" | "supporters" | "customers" | "partners" | "arch";

const PARTS: Record<PartId, { name: string; desc: string; cx: number; cy: number; tint: string }> =
  {
    founders: {
      name: "Founders",
      desc: "Build businesses and invite others in",
      cx: 250,
      cy: 480,
      tint: "#E4E2EC",
    },
    collaborators: {
      name: "Collaborators",
      desc: "Contribute skills, expertise or work",
      cx: 74,
      cy: 390,
      tint: "#DFE2FA",
    },
    supporters: {
      name: "Supporters",
      desc: "Help with feedback, introductions and visibility",
      cx: 426,
      cy: 390,
      tint: "#FCE9F1",
    },
    customers: {
      name: "Customers",
      desc: "Discover and buy from founders' businesses",
      cx: 74,
      cy: 300,
      tint: "#FDF0D5",
    },
    partners: {
      name: "Partners",
      desc: "Create opportunities that benefit both sides",
      cx: 426,
      cy: 300,
      tint: "#E3F5ED",
    },
    arch: {
      name: "Opportunity",
      desc: "What opens up when every part supports the others",
      cx: 250,
      cy: 110,
      tint: "#FBE1DB",
    },
  };

const ORDER: PartId[] = [
  "founders",
  "collaborators",
  "supporters",
  "customers",
  "partners",
  "arch",
];

const NAV: Record<PartId, Partial<Record<string, PartId>>> = {
  arch: { ArrowDown: "customers", ArrowLeft: "customers", ArrowRight: "partners" },
  customers: { ArrowUp: "arch", ArrowDown: "collaborators", ArrowRight: "partners" },
  partners: { ArrowUp: "arch", ArrowDown: "supporters", ArrowLeft: "customers" },
  collaborators: { ArrowUp: "customers", ArrowDown: "founders", ArrowRight: "supporters" },
  supporters: { ArrowUp: "partners", ArrowDown: "founders", ArrowLeft: "collaborators" },
  founders: { ArrowUp: "collaborators", ArrowLeft: "collaborators", ArrowRight: "supporters" },
};

const BLOCKS: {
  id: Exclude<PartId, "arch" | "founders">;
  x: number;
  y: number;
  fill: string;
  text: string;
}[] = [
  { id: "collaborators", x: 0, y: 351, fill: "#3A4BDB", text: "#FFFFFF" },
  { id: "supporters", x: 352, y: 351, fill: "#F2A7C3", text: "#1B1736" },
  { id: "customers", x: 0, y: 262, fill: "#F6B43C", text: "#1B1736" },
  { id: "partners", x: 352, y: 262, fill: "#8FD3B6", text: "#1B1736" },
];

function prefersReduced() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function Building({
  size = "large",
  hadith = true,
}: {
  size?: "large" | "compact";
  hadith?: boolean;
}) {
  const compact = size === "compact";
  const rootRef = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(false);
  const [built, setBuilt] = useState(-1);
  const [ripple, setRipple] = useState<PartId | null>(null);
  const [hover, setHover] = useState<PartId | null>(null);
  const [pinned, setPinned] = useState<PartId | null>(null);
  const pointerDown = useRef(false);
  const wasPinned = useRef(false);

  // Assemble once, when the building first comes into view.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    let assembled = false;
    const assemble = () => {
      if (assembled) return;
      assembled = true;
      for (let i = 0; i <= 6; i++) later(() => setBuilt(i), 120 + i * 170);
      const start = 120 + 7 * 170 + 300;
      ORDER.forEach((id, i) => later(() => setRipple(id), start + i * 110));
      later(() => setRipple(null), start + ORDER.length * 110 + 120);
    };

    if (prefersReduced()) {
      later(() => {
        setReduced(true);
        setBuilt(99);
      }, 0);
      return () => timers.forEach(clearTimeout);
    }
    const el = rootRef.current;
    let io: IntersectionObserver | null = null;
    if (el && "IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io?.disconnect();
          assemble();
        }
      });
      io.observe(el);
      later(() => {
        io?.disconnect();
        assemble();
      }, 1500);
    } else {
      later(assemble, 0);
    }
    return () => {
      timers.forEach(clearTimeout);
      io?.disconnect();
    };
  }, []);

  // Tapping outside unpins the selected part.
  useEffect(() => {
    const onDown = (e: globalThis.PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setPinned(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const sel = hover ?? pinned;
  const S = sel ? PARTS[sel] : null;
  const activeRipple = reduced ? null : ripple;

  function focusPart(id: PartId) {
    rootRef.current?.querySelector<SVGGElement>(`[data-part="${id}"]`)?.focus();
  }

  function look(id: PartId, idx: number) {
    const shown = built >= idx;
    const p = PARTS[id];
    let dx = 0;
    let dy = 0;
    let delay = 0;
    if (!reduced && shown) {
      if (sel === id || activeRipple === id) dy = -8;
      else if (sel === "founders") {
        dy = -5;
        delay = (id === "arch" ? 3 : id === "customers" || id === "partners" ? 2 : 1) * 50;
      } else if (S) {
        const vx = S.cx - p.cx;
        const vy = S.cy - p.cy;
        const d = Math.hypot(vx, vy) || 1;
        dx = (vx / d) * 5;
        dy = (vy / d) * 5;
        delay = Math.min(160, d / 3);
      }
    }
    return {
      style: {
        transform: !shown
          ? "translateY(22px)"
          : `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`,
        opacity: !shown ? 0 : sel && sel !== id ? 0.8 : 1,
        transitionDelay: `${delay.toFixed(0)}ms`,
      },
      selected: sel === id,
    };
  }

  const partOf = (e: { currentTarget: Element }) =>
    (e.currentTarget as SVGGElement).dataset.part as PartId;

  // Shared handlers; each reads which part it belongs to from data-part.
  const handlers = {
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === "mouse") setHover(partOf(e));
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === "mouse") setHover(null);
    },
    onPointerDown: (e: PointerEvent) => {
      pointerDown.current = true;
      wasPinned.current = pinned === partOf(e);
    },
    onClick: (e: React.MouseEvent) => {
      setPinned(wasPinned.current ? null : partOf(e));
      pointerDown.current = false;
      wasPinned.current = false;
    },
    onFocus: (e: React.FocusEvent) => {
      if (!pointerDown.current) setPinned(partOf(e));
    },
    onBlur: (e: React.FocusEvent) => {
      if (!pointerDown.current && !rootRef.current?.contains(e.relatedTarget as Node))
        setPinned(null);
    },
    onKeyDown: (e: KeyboardEvent) => {
      const id = partOf(e);
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setPinned((cur) => (cur === id ? null : id));
      }
      const next = NAV[id][e.key];
      if (next) {
        e.preventDefault();
        focusPart(next);
      }
    },
  };

  function partProps(id: PartId, idx: number) {
    const l = look(id, idx);
    return {
      tabIndex: 0,
      role: "button",
      "data-part": id,
      "aria-label": `${PARTS[id].name}: ${PARTS[id].desc}`,
      "aria-pressed": l.selected,
      className: `${styles.part} ${reduced ? styles.reduced : ""}`,
      style: l.style,
      selected: l.selected,
    };
  }

  const blockFs = compact ? 18 : 17;
  const arch = partProps("arch", 5);
  const founders = partProps("founders", 0);

  return (
    <div
      ref={rootRef}
      data-building=""
      data-assembled={built >= 6}
      className={styles.root}
      style={{ maxWidth: compact ? 310 : 500 }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setPinned(null);
          setHover(null);
          (document.activeElement as HTMLElement | null)?.blur();
        }
      }}
    >
      <svg
        viewBox="-10 -14 520 544"
        role="group"
        aria-label="Fursah House building. Select a part to see its role."
        className={styles.svg}
      >
        <g {...withoutSelected(arch)} {...handlers}>
          <path
            d="M0 250A250 250 0 0 1 500 250H352A102 102 0 0 0 148 250Z"
            fill="#E5533D"
            stroke="#1B1736"
            strokeWidth={arch.selected ? 5 : 0}
            strokeLinejoin="round"
            className={styles.archPath}
          />
          <path
            d="M160 428V250A90 90 0 0 1 340 250V428Z"
            fill={S ? S.tint : "#FFFFFF"}
            className={styles.door}
          />
          <text
            x="250"
            y="296"
            lang="ar"
            className={styles.arabic}
            style={{ fontSize: compact ? 60 : 52, opacity: built >= 6 && !S ? 1 : 0 }}
          >
            فرصة
          </text>
          <foreignObject x="164" y="196" width="172" height="232" className={styles.noPointer}>
            <div
              aria-hidden="true"
              className={styles.doorText}
              style={{ opacity: S ? 1 : 0, transform: S ? "translateY(0px)" : "translateY(8px)" }}
            >
              <span style={{ fontWeight: 600, fontSize: compact ? 26 : 21, lineHeight: 1.15 }}>
                {S?.name}
              </span>
              <span style={{ fontSize: compact ? 21 : 16, lineHeight: 1.3 }}>{S?.desc}</span>
            </div>
          </foreignObject>
        </g>
        <g {...withoutSelected(founders)} {...handlers}>
          <rect
            x="-6"
            y="434"
            width="512"
            height="92"
            rx="16"
            fill="none"
            stroke="#E5533D"
            strokeWidth="3"
            className={styles.ring}
            style={{ opacity: founders.selected ? 1 : 0 }}
          />
          <rect x="0" y="440" width="500" height="80" rx="10" fill="#1B1736" />
          <text
            x="250"
            y="481"
            className={styles.label}
            style={{ fontSize: compact ? 26 : 22, fill: "#FBF5EA" }}
          >
            Founders
          </text>
        </g>
        {BLOCKS.map((b) => {
          const p = partProps(b.id, ORDER.indexOf(b.id));
          return (
            <g key={b.id} {...withoutSelected(p)} {...handlers}>
              <rect
                x={b.x - 6}
                y={b.y - 6}
                width="160"
                height="89"
                rx="16"
                fill="none"
                stroke="#1B1736"
                strokeWidth="3"
                className={styles.ring}
                style={{ opacity: p.selected ? 1 : 0 }}
              />
              <rect x={b.x} y={b.y} width="148" height="77" rx="10" fill={b.fill} />
              <text
                x={b.x + 74}
                y={b.y + 39.5}
                className={styles.label}
                style={{ fontSize: blockFs, fill: b.text }}
              >
                {PARTS[b.id].name}
              </text>
            </g>
          );
        })}
      </svg>
      <p aria-live="polite" className="visually-hidden">
        {S ? `${S.name}. ${S.desc}.` : ""}
      </p>
      {hadith && (
        <figure
          className={styles.hadith}
          style={{ maxWidth: compact ? 330 : 440, opacity: built >= 6 ? 1 : 0 }}
        >
          <blockquote className={styles.quote} style={{ fontSize: compact ? 16 : 18 }}>
            &ldquo;A believer to another believer is like a building whose different parts enforce
            each other.&rdquo;
          </blockquote>
          <figcaption className={styles.cite} style={{ fontSize: compact ? 14 : 15 }}>
            Sahih al-Bukhari 2446
          </figcaption>
        </figure>
      )}
    </div>
  );
}

function withoutSelected<T extends { selected: boolean }>(p: T): Omit<T, "selected"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { selected, ...rest } = p;
  return rest;
}
