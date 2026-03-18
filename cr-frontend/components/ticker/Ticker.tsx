"use client";

import { useMemo } from "react";
import type { Campaign } from "@/lib/types";

export default function Ticker({ campaigns }: { campaigns: Campaign[] }) {
  const items = useMemo(() => {
    if (campaigns.length === 0) return [];

    return [...campaigns]
      .filter((c) => c.price_per_1k_views != null)
      .sort((a, b) => (b.price_per_1k_views ?? 0) - (a.price_per_1k_views ?? 0))
      .slice(0, 15)
      .map((c) => ({
        id: c.id,
        title: c.title ?? "Untitled",
        category: c.category ?? "",
        thumbnail_url: c.thumbnail_url,
        price_per_1k_views: c.price_per_1k_views!,
      }));
  }, [campaigns]);

  if (items.length === 0) return null;

  const renderItems = (key: string) =>
    items.map((item, i) => (
      <span
        key={`${key}-${i}`}
        className="inline-flex items-center gap-2 px-4 border-r border-terminal-border/50"
      >
        {item.thumbnail_url ? (
          <img
            src={item.thumbnail_url}
            alt=""
            className="w-5 h-5 rounded object-cover shrink-0"
            loading="lazy"
          />
        ) : (
          <span className="w-5 h-5 rounded bg-terminal-surface2 inline-flex items-center justify-center text-[10px] text-terminal-muted shrink-0">
            C
          </span>
        )}
        <span className="text-terminal-accent font-mono text-xs font-bold tabular-nums">
          ${item.price_per_1k_views.toFixed(2)}
        </span>
        <span className="text-gray-300 text-[11px] max-w-[160px] truncate">
          {item.title}
        </span>
        <span className="text-terminal-muted text-[10px] uppercase tracking-wider">
          {item.category}
        </span>
      </span>
    ));

  return (
    <div className="overflow-hidden bg-terminal-surface border-b border-terminal-border h-10 flex items-center">
      <div className="ticker-track flex whitespace-nowrap">
        {renderItems("a")}
        {renderItems("b")}
      </div>
    </div>
  );
}
