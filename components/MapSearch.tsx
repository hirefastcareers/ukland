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
      let score = name.startsWith(q) ? 0 : 10;
      if (hit.layer === "city") score += 1;
      else if (hit.layer === "uk_district") score += 2;
      else score += 3;
      scored.push({ hit, score });
    }
    scored.sort((a, b) => a.score - b.score || a.hit.name.localeCompare(b.hit.name));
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
    <div className="relative w-full max-w-[420px]">
      <label htmlFor="map-search" className="sr-only">
        Search countries, cities and towns
      </label>
      <div className="flex items-center gap-2 rounded-sm border border-panel-border bg-panel/90 px-3 py-2.5 shadow-float backdrop-blur-md">
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          className="shrink-0 text-cyan"
        >
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.75" />
          <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          id="map-search"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Delay so click on result registers
            setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search countries, cities & towns…"
          className="w-full bg-transparent text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            className="text-muted hover:text-ink text-sm"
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
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-sm border border-panel-border bg-panel shadow-panel animate-fade-in"
        >
          {results.map((hit, i) => (
            <li key={hit.code} role="option" aria-selected={i === active} id={`${listId}-${i}`}>
              <button
                type="button"
                className={`flex w-full items-baseline justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors ${
                  i === active ? "bg-land-hover" : "hover:bg-land-hover/70"
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(hit)}
                onMouseEnter={() => setActive(i)}
              >
                <span className="font-medium text-ink">{hit.name}</span>
                <span className="shrink-0 text-[11px] uppercase tracking-wider text-muted">
                  {layerLabel(hit.layer)}
                  {hit.subtitle ? ` · ${hit.subtitle}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
