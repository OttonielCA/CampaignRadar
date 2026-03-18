"use client";

import type { AnalyticsItem } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

export default function CategoryCards({ items }: { items: AnalyticsItem[] }) {
  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-5 gap-3">
      {items.map((item, i) => (
        <div
          key={item.category}
          className="animate-fade-up rounded bg-terminal-surface border border-terminal-border p-4 hover:border-terminal-accent/30 transition-colors"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-terminal-amber mb-1.5">
            {item.category}
          </div>
          <div className="font-mono text-xl font-bold text-terminal-accent tabular-nums">
            {formatCurrency(item.total_budget)}
          </div>
          <div className="text-[11px] text-terminal-muted mt-1">
            {item.campaign_count} campaign{item.campaign_count !== 1 ? "s" : ""}
          </div>
        </div>
      ))}
    </div>
  );
}
