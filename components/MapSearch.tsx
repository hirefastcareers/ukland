"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SearchHit } from "@/lib/map";
import { layerLabel } from "@/lib/map";

type Props = {
  index: SearchHit[];
  onSelect: (hit: SearchHit) => void;
};

export default function MapSearch({ index, onSelect }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    const scored: { hit: SearchHit; score: number }[] = [];
    for (const hit of index) {
      const name = hit.name.toLowerCase();
      if (!name.includes(q)) continue;
      let score = 0;
      if (name === q) score += 0;
      else if (name.startsWith(q)) score += 2;
      else if (name.split(/\s+/).some((w) => w.startsWith(q))) score += 4;
      else score += 12;

      // Prefer cities for hometown discovery, then districts, then countries
      if (hit.layer === "city") score += 0;
      else if (hit.layer === "uk_district") score += 1;
      else score += 3;

      // Larger places first when names collide (London UK vs London Canada)
      const pop = hit.population ?? hit.gdp ?? 0;
      score += pop > 0 ? Math.max(0, 8 - Math.log10(pop + 1)) : 6;

      scored.push({ hit, score });
    }
    scored.sort(
      (a, b) =>
        a.score - b.score ||
        (b.hit.population ?? 0) - (a.hit.population ?? 0) ||
        a.hit.name.localeCompare(b.hit.name)
    );
    return scored.slice(0, 8).map((s) => s.hit);
  }, [index, query]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  function choose(hit: SearchHit) {
    setQuery(hit.name);
    setOpen(false);
    onSelect(hit);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[active]);
    }
  }

  return (
    <div className="relative w-full max-w-[min(420px,100%)]">
      <label htmlFor="map-search" className="sr-only">
        Search countries, cities and towns
      </label>
      <div className="flex min-h-[44px] items-center gap-2 border border-panel-border bg-panel/90 px-3 py-2 shadow-float backdrop-blur-md">
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          className="shrink-0 text-gold"
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M20 20l-3.5-3.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          id="map-search"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && results[active] ? `${listId}-${active}` : undefined
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={onKeyDown}
          placeholder="Find a place to buy…"
          className="w-full bg-transparent text-sm text-ink placeholder:text-muted/65 focus:outline-none"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            className="flex h-8 w-8 items-center justify-center text-muted hover:text-ink"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        )}
      </div>

      {open && results.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-[min(320px,50vh)] overflow-y-auto border border-panel-border bg-panel shadow-panel animate-fade-in"
        >
          {results.map((hit, i) => (
            <li
              key={hit.code}
              role="option"
              aria-selected={i === active}
              id={`${listId}-${i}`}
            >
              <button
                type="button"
                className={`flex w-full items-baseline justify-between gap-3 px-3 py-3 text-left text-sm transition-colors ${
                  i === active ? "bg-land-hover" : "hover:bg-land-hover/70"
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(hit)}
                onMouseEnter={() => setActive(i)}
              >
                <span className="font-medium text-ink">{hit.name}</span>
                <span className="shrink-0 text-[11px] text-muted">
                  {layerLabel(hit.layer)}
                  {hit.subtitle && hit.subtitle !== layerLabel(hit.layer)
                    ? ` · ${hit.subtitle}`
                    : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
