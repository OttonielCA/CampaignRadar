"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import type { Campaign, FilterState } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";

interface FilterBarProps {
  campaigns: Campaign[];
  filters: FilterState;
  onChange: (filters: FilterState) => void;
}

export default function FilterBar({
  campaigns,
  filters,
  onChange,
}: FilterBarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchLocal, setSearchLocal] = useState(filters.search);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchLocal !== filters.search) {
        onChange({ ...filters, search: searchLocal });
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchLocal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Compute dynamic filter options
  const { categories, platforms, maxPrice, maxBudget } = useMemo(() => {
    const cats = [
      ...new Set(
        campaigns.map((c) => c.category).filter(Boolean) as string[]
      ),
    ].sort();

    const plats = [
      ...new Set(campaigns.flatMap((c) => c.social_platforms ?? [])),
    ].sort();

    const mp = Math.ceil(
      Math.max(0, ...campaigns.map((c) => c.price_per_1k_views ?? 0))
    );
    const mb = Math.ceil(
      Math.max(0, ...campaigns.map((c) => c.total_budget ?? 0))
    );

    return { categories: cats, platforms: plats, maxPrice: mp, maxBudget: mb };
  }, [campaigns]);

  // Effective max values (replace Infinity with computed max)
  const effectivePriceMax =
    filters.priceMax === Infinity ? maxPrice : filters.priceMax;
  const effectiveBudgetMax =
    filters.budgetMax === Infinity ? maxBudget : filters.budgetMax;

  // Count active filters
  const activeCount = useMemo(() => {
    let count = 0;
    if (filters.search) count++;
    if (filters.categories.size) count++;
    if (filters.statuses.size) count++;
    if (filters.platforms.size) count++;
    if (filters.priceMin > 0 || effectivePriceMax < maxPrice) count++;
    if (filters.budgetMin > 0 || effectiveBudgetMax < maxBudget) count++;
    return count;
  }, [filters, effectivePriceMax, effectiveBudgetMax, maxPrice, maxBudget]);

  const handleCheckbox = useCallback(
    (group: "categories" | "statuses" | "platforms", value: string, checked: boolean) => {
      const newSet = new Set(filters[group]);
      if (checked) newSet.add(value);
      else newSet.delete(value);
      onChange({ ...filters, [group]: newSet });
    },
    [filters, onChange]
  );

  const clearAll = useCallback(() => {
    setSearchLocal("");
    onChange({
      search: "",
      categories: new Set(),
      statuses: new Set(),
      platforms: new Set(),
      priceMin: 0,
      priceMax: Infinity,
      budgetMin: 0,
      budgetMax: Infinity,
      quickFilter: filters.quickFilter,
    });
  }, [onChange, filters.quickFilter]);

  const STATUSES = [
    { value: "new", label: "New", color: "text-terminal-muted" },
    { value: "in_progress", label: "In Progress", color: "text-amber-400" },
    { value: "completed", label: "Completed", color: "text-emerald-400" },
    { value: "rejected", label: "Rejected", color: "text-red-400" },
  ];

  return (
    <div className="space-y-2">
      {/* Top row */}
      <div className="flex items-center gap-3">
        <div className="relative">
          <input
            type="text"
            value={searchLocal}
            onChange={(e) => setSearchLocal(e.target.value)}
            placeholder="Search title or brand..."
            className="bg-terminal-surface border border-terminal-border rounded px-3 py-1.5 pl-8 text-xs text-white placeholder:text-terminal-muted focus:outline-none focus:border-terminal-accent/50 w-72 font-mono"
          />
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-terminal-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </div>
        {activeCount > 0 && (
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-terminal-accent/20 text-terminal-accent border border-terminal-accent/30">
            {activeCount} active
          </span>
        )}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 text-xs text-terminal-muted hover:text-white transition-colors font-mono border border-terminal-border rounded px-3 py-1.5 hover:border-terminal-muted"
        >
          Filters
          <span className={cn("filter-chevron text-[8px]", isOpen && "open")}>
            &#9660;
          </span>
        </button>
        {activeCount > 0 && (
          <button
            onClick={clearAll}
            className="text-[10px] font-mono px-2 py-1 rounded border border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
          >
            CLEAR
          </button>
        )}
      </div>

      {/* Collapsible panel */}
      {isOpen && (
        <div className="bg-terminal-surface border border-terminal-border rounded-lg overflow-hidden">
          {/* Panel header */}
          <div className="px-5 py-3 border-b border-terminal-border/50 flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-widest text-terminal-accent">
              Filter Controls
            </span>
            <span className="text-[10px] font-mono text-terminal-muted">
              {campaigns.length} total campaigns
            </span>
          </div>

          <div className="grid grid-cols-3 gap-0 divide-x divide-terminal-border/50">
            {/* Column 1 — Categories */}
            <div className="p-5 space-y-5">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-1 h-3 bg-terminal-amber rounded-full" />
                  <span className="text-[10px] uppercase tracking-widest text-terminal-amber font-semibold">
                    Categories
                  </span>
                  {filters.categories.size > 0 && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-terminal-amber/10 text-terminal-amber border border-terminal-amber/20">
                      {filters.categories.size}
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 max-h-36 overflow-y-auto pr-1">
                  {categories.map((cat) => (
                    <label
                      key={cat}
                      className={cn(
                        "flex items-center gap-2 text-[11px] cursor-pointer select-none rounded px-2 py-1.5 transition-colors",
                        filters.categories.has(cat)
                          ? "bg-terminal-accent/10 text-white"
                          : "text-gray-400 hover:text-gray-200 hover:bg-terminal-surface2/50"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={filters.categories.has(cat)}
                        onChange={(e) =>
                          handleCheckbox("categories", cat, e.target.checked)
                        }
                        className="accent-terminal-accent"
                      />
                      {cat}
                    </label>
                  ))}
                </div>
              </div>

              {/* Platforms */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-1 h-3 bg-sky-400 rounded-full" />
                  <span className="text-[10px] uppercase tracking-widest text-sky-400 font-semibold">
                    Platforms
                  </span>
                  {filters.platforms.size > 0 && (
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20">
                      {filters.platforms.size}
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 max-h-28 overflow-y-auto pr-1">
                  {platforms.map((p) => (
                    <label
                      key={p}
                      className={cn(
                        "flex items-center gap-2 text-[11px] cursor-pointer select-none rounded px-2 py-1.5 transition-colors",
                        filters.platforms.has(p)
                          ? "bg-terminal-accent/10 text-white"
                          : "text-gray-400 hover:text-gray-200 hover:bg-terminal-surface2/50"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={filters.platforms.has(p)}
                        onChange={(e) =>
                          handleCheckbox("platforms", p, e.target.checked)
                        }
                        className="accent-terminal-accent"
                      />
                      {p}
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Column 2 — Status */}
            <div className="p-5">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-1 h-3 bg-emerald-400 rounded-full" />
                <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-semibold">
                  Status
                </span>
                {filters.statuses.size > 0 && (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    {filters.statuses.size}
                  </span>
                )}
              </div>
              <div className="space-y-0.5">
                {STATUSES.map((s) => (
                  <label
                    key={s.value}
                    className={cn(
                      "flex items-center gap-2 text-[11px] cursor-pointer select-none rounded px-2 py-1.5 transition-colors",
                      filters.statuses.has(s.value)
                        ? "bg-terminal-accent/10 text-white"
                        : "text-gray-400 hover:text-gray-200 hover:bg-terminal-surface2/50"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={filters.statuses.has(s.value)}
                      onChange={(e) =>
                        handleCheckbox("statuses", s.value, e.target.checked)
                      }
                      className="accent-terminal-accent"
                    />
                    <span className={cn("w-1.5 h-1.5 rounded-full", {
                      "bg-terminal-muted": s.value === "new",
                      "bg-amber-400": s.value === "in_progress",
                      "bg-emerald-400": s.value === "completed",
                      "bg-red-400": s.value === "rejected",
                    })} />
                    {s.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Column 3 — Range sliders */}
            <div className="p-5 space-y-5">
              {/* Price/1K range */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-1 h-3 bg-terminal-accent rounded-full" />
                    <span className="text-[10px] uppercase tracking-widest text-terminal-accent font-semibold">
                      Price/1K
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-terminal-accent tabular-nums">
                    ${filters.priceMin.toFixed(1)} &ndash; ${effectivePriceMax.toFixed(1)}
                  </span>
                </div>
                <div className="space-y-3 px-1">
                  <div>
                    <div className="flex justify-between text-[9px] font-mono text-terminal-muted mb-1">
                      <span>MIN</span>
                      <span className="text-gray-300">${filters.priceMin.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxPrice}
                      value={filters.priceMin}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val <= effectivePriceMax) {
                          onChange({ ...filters, priceMin: val });
                        }
                      }}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] font-mono text-terminal-muted mb-1">
                      <span>MAX</span>
                      <span className="text-gray-300">${effectivePriceMax.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxPrice}
                      value={effectivePriceMax}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val >= filters.priceMin) {
                          onChange({ ...filters, priceMax: val });
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Budget range */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-1 h-3 bg-terminal-accent rounded-full" />
                    <span className="text-[10px] uppercase tracking-widest text-terminal-accent font-semibold">
                      Budget
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-terminal-accent tabular-nums">
                    {formatCurrency(filters.budgetMin)} &ndash; {formatCurrency(effectiveBudgetMax)}
                  </span>
                </div>
                <div className="space-y-3 px-1">
                  <div>
                    <div className="flex justify-between text-[9px] font-mono text-terminal-muted mb-1">
                      <span>MIN</span>
                      <span className="text-gray-300">{formatCurrency(filters.budgetMin)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxBudget}
                      value={filters.budgetMin}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val <= effectiveBudgetMax) {
                          onChange({ ...filters, budgetMin: val });
                        }
                      }}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[9px] font-mono text-terminal-muted mb-1">
                      <span>MAX</span>
                      <span className="text-gray-300">{formatCurrency(effectiveBudgetMax)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxBudget}
                      value={effectiveBudgetMax}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val >= filters.budgetMin) {
                          onChange({ ...filters, budgetMax: val });
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
