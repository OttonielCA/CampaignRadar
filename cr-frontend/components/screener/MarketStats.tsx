"use client";

import { useMemo } from "react";
import type { Campaign } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

export default function MarketStats({ campaigns }: { campaigns: Campaign[] }) {
  const stats = useMemo(() => {
    const totalMarket = campaigns.reduce(
      (sum, c) => sum + (c.total_budget ?? 0),
      0
    );

    const priceValues = campaigns
      .map((c) => c.price_per_1k_views)
      .filter((v): v is number => v != null);
    const avgPrice =
      priceValues.length > 0
        ? priceValues.reduce((a, b) => a + b, 0) / priceValues.length
        : 0;

    const activeCampaigns = campaigns.filter(
      (c) => (c.progress_pct ?? 0) < 100
    ).length;

    const totalSpent = campaigns.reduce(
      (sum, c) => sum + (c.budget_spent ?? 0),
      0
    );

    return [
      { label: "Total Market", value: formatCurrency(totalMarket), accent: true },
      { label: "Avg Price/1K", value: `$${avgPrice.toFixed(2)}`, accent: true },
      { label: "Active Campaigns", value: String(activeCampaigns), accent: false },
      { label: "Total Spent", value: formatCurrency(totalSpent), accent: true },
    ];
  }, [campaigns]);

  return (
    <div className="flex gap-4">
      {stats.map((s) => (
        <div
          key={s.label}
          className="bg-terminal-surface border border-terminal-border rounded px-4 py-2"
        >
          <div className="text-[10px] uppercase tracking-wider text-terminal-muted mb-0.5">
            {s.label}
          </div>
          <div
            className={`font-mono font-bold tabular-nums ${
              s.accent ? "text-terminal-accent" : "text-white"
            }`}
          >
            {s.value}
          </div>
        </div>
      ))}
    </div>
  );
}
