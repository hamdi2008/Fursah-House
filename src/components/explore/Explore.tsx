"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { trackEvent } from "@/lib/analytics";
import { CATEGORIES, CATEGORY_STYLE, STAGES } from "@/lib/content";
import type { ExploreItem, ExploreResult } from "@/lib/data/explore";
import {
  DEFAULT_QUERY,
  EXPLORE_TABS,
  PAGE_SIZE,
  exploreApiParams,
  exploreUrl,
  filtersActive,
  parseExploreQuery,
  type ExploreQuery,
  type ExploreTab,
} from "@/lib/explore";
import { CardSkeleton, ExploreCard } from "./ExploreCards";
import styles from "./Explore.module.css";

type Status = "ready" | "loading" | "error";

async function fetchPage(
  q: ExploreQuery,
  offset: number,
  signal?: AbortSignal,
): Promise<ExploreResult> {
  const res = await fetch(`/api/explore?${exploreApiParams(q, offset)}`, { signal });
  if (!res.ok) throw new Error("explore_failed");
  return res.json();
}

/**
 * Homepage discovery. Tabs change history (pushState); search and filters replace the current
 * entry (replaceState); Back/Forward restores the view. The first page is server-rendered.
 */
export function Explore({
  initialQuery,
  initial,
}: {
  initialQuery: ExploreQuery;
  /** Null when the server couldn't load the first page; the error state offers Try again. */
  initial: ExploreResult | null;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [items, setItems] = useState<ExploreItem[]>(initial?.items ?? []);
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [options, setOptions] = useState(initial?.options ?? []);
  const [status, setStatus] = useState<Status>(initial ? "ready" : "error");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const firstNewRef = useRef<number | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const skipFetch = useRef(true);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchEventTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tab = EXPLORE_TABS.find((t) => t.id === query.tab)!;

  const load = useCallback(async (q: ExploreQuery) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus("loading");
    setMoreError(false);
    try {
      const res = await fetchPage(q, 0, ctrl.signal);
      setItems(res.items);
      setTotal(res.total);
      setOptions(res.options);
      setStatus("ready");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setStatus("error");
    }
  }, []);

  // Fetch whenever the query changes (except on first render, which the server already did).
  useEffect(() => {
    if (skipFetch.current) {
      skipFetch.current = false;
      return;
    }
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => void load(query), 250);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [query, load]);

  // Back/Forward restores the tab, search and filters from the URL.
  useEffect(() => {
    const onPop = () => setQuery(parseExploreQuery(new URLSearchParams(window.location.search)));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function update(patch: Partial<ExploreQuery>, push = false) {
    const next = { ...query, ...patch };
    setQuery(next);
    // One analytics event once the visitor pauses: whether they searched or filtered, never what
    // they typed.
    if (searchEventTimer.current) clearTimeout(searchEventTimer.current);
    if (filtersActive(next)) {
      searchEventTimer.current = setTimeout(
        () =>
          trackEvent("search", {
            search_scope: next.tab,
            has_query: next.q.trim() !== "",
            filters_used: filtersActive({ ...next, q: "" }),
          }),
        1500,
      );
    }
    const url = exploreUrl(next) + window.location.hash;
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      if (push) window.history.pushState(null, "", url);
      else window.history.replaceState(null, "", url);
    }
  }

  function selectTab(id: ExploreTab, focus = false) {
    if (id !== query.tab) {
      // Each tab starts with its own default filters; search text carries over.
      update({ ...DEFAULT_QUERY, q: query.q, tab: id }, true);
    }
    if (focus) tabRefs.current[id]?.focus();
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const n = EXPLORE_TABS.length;
    const next =
      e.key === "ArrowRight"
        ? (i + 1) % n
        : e.key === "ArrowLeft"
          ? (i - 1 + n) % n
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? n - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    selectTab(EXPLORE_TABS[next].id, true);
  }

  async function loadMore() {
    if (loadingMore) return;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await fetchPage(query, items.length);
      firstNewRef.current = items.length;
      setItems((cur) => [...cur, ...res.items]);
      setTotal(res.total);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  // After Load More, move focus to the first new card so keyboard users continue from there.
  useEffect(() => {
    if (firstNewRef.current === null) return;
    const link = listRef.current?.children[firstNewRef.current]?.querySelector<HTMLElement>("a");
    firstNewRef.current = null;
    link?.focus();
  }, [items]);

  const active = filtersActive(query);
  const clearFilters = () => update({ ...DEFAULT_QUERY, tab: query.tab });
  const empty = status === "ready" && items.length === 0;
  const allShown = items.length >= total;

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <div>
          <h2 id="explore-h" className={styles.title}>
            Explore <span className={styles.titleAccent}>Fursah House</span>
          </h2>
          <p className={styles.lead}>
            Discover opportunities, meet founders, and explore what they&rsquo;re building.
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="What to explore" className={styles.tabs}>
        {EXPLORE_TABS.map((t, i) => {
          const on = t.id === query.tab;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls="explore-panel"
              tabIndex={on ? 0 : -1}
              className={`${styles.tab} ${on ? styles.tabOn : ""}`}
              onClick={() => selectTab(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              <span aria-hidden="true" className={styles.tabDot} style={{ background: t.color }} />
              {t.short === t.label ? (
                t.label
              ) : (
                <>
                  <span className={styles.tabLong}>{t.label}</span>
                  <span className={styles.tabShort} aria-hidden="true">
                    {t.short}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div
        id="explore-panel"
        role="tabpanel"
        aria-labelledby={`tab-${query.tab}`}
        className={styles.tabpanel}
      >
        <div className={styles.controls}>
          <label className={styles.search}>
            <span className="visually-hidden">Search {tab.noun}</span>
            <svg aria-hidden="true" viewBox="0 0 20 20" className={styles.searchIcon}>
              <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="m14 14 4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query.q}
              placeholder={`Search ${tab.noun}`}
              onChange={(e) => update({ q: e.target.value })}
              maxLength={100}
              className={styles.searchInput}
            />
          </label>
          <SelectFilter query={query} options={options} onChange={update} />
        </div>

        {query.tab === "opportunities" && (
          <div role="group" aria-label="Category" className={styles.chips}>
            {["All", ...CATEGORIES].map((c) => (
              <Chip
                key={c}
                label={c === "All" ? "All categories" : c}
                on={query.category === c}
                dot={c === "All" ? undefined : CATEGORY_STYLE[c as (typeof CATEGORIES)[number]].bg}
                onClick={() => update({ category: c })}
              />
            ))}
          </div>
        )}
        {query.tab === "projects" && (
          <div role="group" aria-label="Stage" className={styles.chips}>
            {["All", ...STAGES].map((s) => (
              <Chip
                key={s}
                label={s === "All" ? "All stages" : s}
                on={query.stage === s}
                onClick={() => update({ stage: s })}
              />
            ))}
          </div>
        )}

        <div className={styles.resultRow}>
          <p className={styles.resultLine} aria-live="polite">
            {status === "loading"
              ? `Loading ${tab.noun}…`
              : status === "ready" && items.length > 0
                ? `Showing ${items.length} of ${total} ${total === 1 ? tab.one : tab.label2}`
                : ""}
          </p>
          {active && (
            <button type="button" className={styles.clear} onClick={clearFilters}>
              Clear filters <span aria-hidden="true">×</span>
            </button>
          )}
        </div>

        {status === "loading" && (
          <div className={styles.grid} aria-hidden="true">
            {Array.from({ length: 3 }, (_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        )}

        {status === "error" && (
          <div className={styles.state} role="alert">
            <p className={styles.stateTitle}>We couldn&rsquo;t load {tab.noun} just now.</p>
            <p className={styles.stateBody}>Check your connection and try again.</p>
            <button type="button" className={styles.outline} onClick={() => void load(query)}>
              Try again
            </button>
          </div>
        )}

        {empty && (
          <div className={styles.state}>
            <EmptyMark />
            <p className={styles.stateTitle}>
              {active ? `No ${tab.noun} match your search.` : `${tab.none} published yet.`}
            </p>
            <p className={styles.stateBody}>
              {active
                ? "Try different words or fewer filters."
                : "New listings appear here as soon as founders publish them."}
            </p>
            {active && (
              <button type="button" className={styles.outline} onClick={clearFilters}>
                Clear search and filters
              </button>
            )}
          </div>
        )}

        {status === "ready" && items.length > 0 && (
          <>
            <ul
              ref={listRef}
              className={styles.grid}
              onClick={(e) => {
                const href = (e.target as Element).closest("a")?.getAttribute("href") ?? "";
                const type = href.match(/^\/(founder|project|opportunit)/)?.[1];
                if (type)
                  trackEvent("select_content", {
                    content_type: type === "opportunit" ? "opportunity" : type,
                    location: "explore",
                  });
              }}
            >
              {items.map((item) => (
                <li
                  key={`${item.kind}-${"opportunity" in item ? item.opportunity.id : "founder" in item ? item.founder.id : item.project.id}`}
                >
                  <ExploreCard item={item} />
                </li>
              ))}
            </ul>
            <div className={styles.more}>
              {!allShown && (
                <button
                  type="button"
                  className={styles.outline}
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                >
                  {loadingMore ? "Loading…" : `Load more ${tab.noun}`}
                </button>
              )}
              {moreError && (
                <p role="alert" className={styles.stateBody}>
                  We couldn&rsquo;t load more just now. Try again.
                </p>
              )}
              {allShown && total > PAGE_SIZE && (
                <p className={styles.endLine}>That&rsquo;s everything that matches.</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SelectFilter({
  query,
  options,
  onChange,
}: {
  query: ExploreQuery;
  options: string[];
  onChange: (p: Partial<ExploreQuery>) => void;
}) {
  if (query.tab === "opportunities") {
    return (
      <label className={styles.selectWrap}>
        <span className="visually-hidden">Remote or in person</span>
        <select
          className={styles.select}
          value={query.loc}
          onChange={(e) => onChange({ loc: e.target.value })}
        >
          <option value="any">Remote or in person</option>
          <option value="remote">Remote</option>
          <option value="in_person">In person</option>
        </select>
      </label>
    );
  }
  const isFounders = query.tab === "founders";
  const value = isFounders ? query.floc : query.pcat;
  if (options.length === 0 && value === "any") return null;
  return (
    <label className={styles.selectWrap}>
      <span className="visually-hidden">{isFounders ? "Location" : "Category"}</span>
      <select
        className={styles.select}
        value={value}
        onChange={(e) => onChange(isFounders ? { floc: e.target.value } : { pcat: e.target.value })}
      >
        <option value="any">{isFounders ? "Any location" : "Any category"}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function Chip({
  label,
  on,
  dot,
  onClick,
}: {
  label: string;
  on: boolean;
  dot?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`${styles.chip} ${on ? styles.chipOn : ""}`}
      onClick={onClick}
    >
      {dot && <span aria-hidden="true" className={styles.chipDot} style={{ background: dot }} />}
      {label}
    </button>
  );
}

/** Outline of the doorway mark, used in empty states. */
function EmptyMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 70" width="56" height="62">
      <path d="M1 31A31 31 0 0 1 63 31H46A14 14 0 0 0 18 31Z" fill="#E5533D" />
      <rect
        x="1"
        y="37"
        width="17"
        height="14"
        rx="3"
        fill="none"
        stroke="#1B1736"
        strokeOpacity=".3"
        strokeWidth="2"
      />
      <rect
        x="46"
        y="37"
        width="17"
        height="14"
        rx="3"
        fill="none"
        stroke="#1B1736"
        strokeOpacity=".3"
        strokeWidth="2"
      />
      <rect x="0" y="56" width="64" height="14" rx="3" fill="#1B1736" />
    </svg>
  );
}
