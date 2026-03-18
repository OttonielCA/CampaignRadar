"use client";

import { useState, useMemo } from "react";
import type { Campaign } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  new: "bg-terminal-muted/20 text-terminal-muted",
  in_progress: "bg-amber-500/20 text-amber-400",
  completed: "bg-emerald-500/20 text-emerald-400",
  rejected: "bg-red-500/20 text-red-400",
};

const STATUS_ORDER: Record<string, number> = {
  in_progress: 0,
  new: 1,
  completed: 2,
  rejected: 3,
};

type Tab = "all" | "active" | "new" | "done";

interface CampaignListProps {
  campaigns: Campaign[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function CampaignList({
  campaigns,
  selectedId,
  onSelect,
}: CampaignListProps) {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");

  const filtered = useMemo(() => {
    let list = campaigns;

    // Tab filter
    if (tab === "active") list = list.filter((c) => c.internal_status === "in_progress");
    else if (tab === "new") list = list.filter((c) => c.internal_status === "new");
    else if (tab === "done")
      list = list.filter(
        (c) => c.internal_status === "completed" || c.internal_status === "rejected"
      );

    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          (c.title ?? "").toLowerCase().includes(q) ||
          (c.brand ?? "").toLowerCase().includes(q) ||
          (c.category ?? "").toLowerCase().includes(q)
      );
    }

    // Sort: status priority, then price DESC
    return [...list].sort((a, b) => {
      const sa = STATUS_ORDER[a.internal_status] ?? 99;
      const sb = STATUS_ORDER[b.internal_status] ?? 99;
      if (sa !== sb) return sa - sb;
      return (b.price_per_1k_views ?? 0) - (a.price_per_1k_views ?? 0);
    });
  }, [campaigns, tab, search]);

  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "new", label: "New" },
    { key: "done", label: "Done" },
  ];

  return (
    <div className="w-[320px] h-full overflow-y-auto border-r border-terminal-border bg-terminal-surface flex flex-col">
      {/* Filter bar */}
      <div className="p-2 border-b border-terminal-border space-y-2">
        <input
          type="text"
          placeholder="Search campaigns..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 placeholder:text-terminal-muted focus:outline-none focus:border-terminal-accent"
        />
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "px-2 py-0.5 text-[10px] font-mono rounded transition-colors",
                tab === t.key
                  ? "bg-terminal-accent text-terminal-bg font-semibold"
                  : "text-terminal-muted hover:text-gray-200"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Campaign rows */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="text-center text-terminal-muted text-xs font-mono py-8">
            No campaigns found.
          </div>
        )}
        {filtered.map((c) => (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={cn(
              "w-full text-left px-3 py-2 border-b border-terminal-border transition-colors flex items-start gap-2",
              selectedId === c.id
                ? "border-l-2 border-l-terminal-accent bg-terminal-surface2"
                : "hover:bg-terminal-surface2/50 border-l-2 border-l-transparent"
            )}
          >
            {/* Thumbnail */}
            {c.thumbnail_url ? (
              <img
                src={c.thumbnail_url}
                alt=""
                className="w-7 h-7 object-cover rounded flex-shrink-0 mt-0.5"
                loading="lazy"
              />
            ) : (
              <div className="w-7 h-7 rounded bg-terminal-surface2 flex items-center justify-center text-terminal-muted text-[10px] flex-shrink-0 mt-0.5">
                C
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs text-gray-200 font-medium truncate">
                {c.title ?? "\u2014"}
              </div>
              <div className="text-[10px] text-terminal-muted truncate">
                {c.brand ?? ""} {c.category ? `\u00B7 ${c.category}` : ""}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={cn(
                    "inline-block px-1.5 py-0 rounded text-[9px] font-semibold",
                    STATUS_STYLES[c.internal_status] ?? STATUS_STYLES.new
                  )}
                >
                  {c.internal_status}
                </span>
                {c.price_per_1k_views != null && (
                  <span className="text-[10px] font-mono text-terminal-accent tabular-nums">
                    ${c.price_per_1k_views.toFixed(2)}/K
                  </span>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
