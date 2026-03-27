"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import type { Campaign } from "@/lib/types";
import { Search, Check } from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  new: "bg-terminal-muted/20 text-terminal-muted",
  in_progress: "bg-amber-500/20 text-amber-400",
  completed: "bg-emerald-500/20 text-emerald-400",
  rejected: "bg-red-500/20 text-red-400",
};

interface CampaignPickerProps {
  campaigns: Campaign[];
  pinnedIds: string[];
  onSelect: (id: string) => void;
}

export default function CampaignPicker({
  campaigns,
  pinnedIds,
  onSelect,
}: CampaignPickerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    if (!query.trim()) return campaigns.slice(0, 20);
    const q = query.toLowerCase();
    return campaigns.filter(
      (c) =>
        (c.title ?? "").toLowerCase().includes(q) ||
        (c.brand ?? "").toLowerCase().includes(q) ||
        (c.category ?? "").toLowerCase().includes(q)
    );
  }, [campaigns, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [filtered]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setOpen(true);
        e.preventDefault();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filtered[highlightIdx]) {
      e.preventDefault();
      handleSelect(filtered[highlightIdx].id);
    } else if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  }

  function handleSelect(id: string) {
    onSelect(id);
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
  }

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <div className="flex items-center gap-2 bg-terminal-surface border border-terminal-border rounded px-3 py-2">
        <Search className="w-3.5 h-3.5 text-terminal-muted flex-shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search campaigns to add..."
          className="flex-1 bg-transparent text-xs font-mono text-gray-200 placeholder:text-terminal-muted/60 outline-none"
        />
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-terminal-surface border border-terminal-border rounded shadow-lg max-h-72 overflow-y-auto z-50">
          {filtered.map((c, idx) => {
            const isPinned = pinnedIds.includes(c.id);
            return (
              <button
                key={c.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(c.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                  idx === highlightIdx
                    ? "bg-terminal-surface2"
                    : "hover:bg-terminal-surface2/50"
                }`}
              >
                {c.thumbnail_url ? (
                  <img
                    src={c.thumbnail_url}
                    alt=""
                    className="w-6 h-6 rounded object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="w-6 h-6 rounded bg-terminal-surface2 flex items-center justify-center text-terminal-muted text-[10px] flex-shrink-0">
                    C
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-mono text-gray-200 truncate">
                    {c.title ?? "Untitled"}
                  </div>
                  <div className="text-[10px] text-terminal-muted font-mono truncate">
                    {c.brand ?? ""}{" "}
                    {c.category ? `· ${c.category}` : ""}
                  </div>
                </div>
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded font-semibold flex-shrink-0 ${
                    STATUS_STYLES[c.internal_status] ?? STATUS_STYLES.new
                  }`}
                >
                  {c.internal_status.replace("_", " ")}
                </span>
                {c.price_per_1k_views != null && (
                  <span className="text-[10px] font-mono text-terminal-accent flex-shrink-0">
                    ${c.price_per_1k_views.toFixed(2)}
                  </span>
                )}
                {isPinned && (
                  <Check className="w-3 h-3 text-terminal-accent flex-shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {open && query.trim() && filtered.length === 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-terminal-surface border border-terminal-border rounded shadow-lg p-4 z-50">
          <div className="text-xs text-terminal-muted font-mono text-center">
            No campaigns found.
          </div>
        </div>
      )}
    </div>
  );
}
