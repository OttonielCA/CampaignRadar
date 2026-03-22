"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import type { Campaign, Account, BudgetSnapshot } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";
import SparklineChart from "./SparklineChart";

type SortColumn = "price_per_1k_views" | "total_budget" | "progress_pct";
type SortDir = "asc" | "desc";

interface SortState {
  column: SortColumn;
  direction: SortDir;
}

const STATUS_STYLES: Record<string, string> = {
  new: "bg-terminal-muted/20 text-terminal-muted",
  in_progress: "bg-amber-500/20 text-amber-400",
  completed: "bg-emerald-500/20 text-emerald-400",
  rejected: "bg-red-500/20 text-red-400",
};

interface CampaignGridProps {
  campaigns: Campaign[];
  accounts: Account[];
  sparklineData: Record<string, BudgetSnapshot[]>;
  onRowClick?: (campaignId: string) => void;
}

export default function CampaignGrid({
  campaigns,
  accounts,
  sparklineData,
  onRowClick,
}: CampaignGridProps) {
  const [sort, setSort] = useState<SortState | null>(null);

  const sorted = useMemo(() => {
    if (!sort) return campaigns;
    const { column, direction } = sort;
    return [...campaigns].sort((a, b) => {
      const av = a[column] ?? 0;
      const bv = b[column] ?? 0;
      return direction === "asc" ? av - bv : bv - av;
    });
  }, [campaigns, sort]);

  const toggleSort = (col: SortColumn) => {
    setSort((prev) => {
      if (!prev || prev.column !== col) return { column: col, direction: "desc" };
      if (prev.direction === "desc") return { column: col, direction: "asc" };
      return null;
    });
  };

  const sortArrow = (col: SortColumn) => {
    if (!sort || sort.column !== col) return null;
    return sort.direction === "desc" ? " \u25BC" : " \u25B2";
  };

  if (campaigns.length === 0) {
    return (
      <div className="text-center text-terminal-muted py-12 font-mono text-sm">
        No campaigns match your filters.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 z-10 bg-terminal-bg">
          <tr className="border-b border-terminal-border text-terminal-muted uppercase text-[10px] tracking-wider">
            <th className="px-3 py-2">Thumb</th>
            <th className="px-3 py-2">Title / Brand</th>
            <th className="px-3 py-2">Category</th>
            <th
              className="px-3 py-2 text-right cursor-pointer hover:text-white transition-colors select-none"
              onClick={() => toggleSort("price_per_1k_views")}
            >
              Price/1K{sortArrow("price_per_1k_views")}
            </th>
            <th
              className="px-3 py-2 cursor-pointer hover:text-white transition-colors select-none"
              onClick={() => toggleSort("total_budget")}
            >
              Budget{sortArrow("total_budget")}
            </th>
            <th className="px-3 py-2">Trend</th>
            <th className="px-3 py-2">Platforms</th>
            <th className="px-3 py-2">Resources</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Account</th>
            <th className="px-3 py-2">Action</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((c) => {
            const crUrl = `https://contentrewards.com/discover/${encodeURIComponent(c.id)}`;
            const pct =
              c.progress_pct ??
              (c.total_budget && c.budget_spent != null
                ? Math.round((c.budget_spent / c.total_budget) * 100)
                : 0);
            const barColor =
              pct > 80
                ? "bg-red-500"
                : pct > 50
                  ? "bg-amber-500"
                  : "bg-emerald-500";
            const account = accounts.find(
              (a) => a.id === c.assigned_account_id
            );

            return (
              <tr
                key={c.id}
                className="border-b border-terminal-border hover:bg-terminal-surface2/50 transition-colors cursor-pointer"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a, button")) return;
                  onRowClick?.(c.id);
                }}
              >
                {/* Thumbnail */}
                <td className="px-3 py-2 align-middle">
                  <a href={crUrl} target="_blank" rel="noopener noreferrer">
                    {c.thumbnail_url ? (
                      <img
                        src={c.thumbnail_url}
                        alt=""
                        className="w-9 h-9 object-cover rounded block"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded bg-terminal-surface2 flex items-center justify-center text-terminal-muted text-sm">
                        C
                      </div>
                    )}
                  </a>
                </td>

                {/* Title / Brand */}
                <td className="px-3 py-2 align-middle">
                  <div className="max-w-[200px]">
                    <a
                      href={crUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-gray-200 whitespace-nowrap overflow-hidden text-ellipsis block hover:text-terminal-accent transition-colors"
                      title={c.title ?? ""}
                    >
                      {c.title ?? "\u2014"}
                    </a>
                    <div className="text-terminal-muted text-[11px]">
                      {c.brand ?? ""}
                    </div>
                  </div>
                </td>

                {/* Category / Sub-niche */}
                <td className="px-3 py-2 align-middle">
                  <div>
                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-terminal-surface2 text-terminal-amber border border-terminal-border">
                      {c.category ?? "\u2014"}
                    </span>
                    <div className="text-[10px] text-terminal-muted mt-0.5">
                      {c.sub_niche ?? ""}
                    </div>
                  </div>
                </td>

                {/* Price/1K */}
                <td className="px-3 py-2 align-middle text-right">
                  {c.price_per_1k_views != null ? (
                    <span className="font-mono font-bold text-terminal-accent tabular-nums">
                      ${c.price_per_1k_views.toFixed(2)}
                    </span>
                  ) : (
                    <span className="font-mono text-terminal-muted">&mdash;</span>
                  )}
                </td>

                {/* Budget */}
                <td className="px-3 py-2 align-middle">
                  <div className="min-w-[100px]">
                    <div className="bg-terminal-surface2 rounded-full h-1.5 overflow-hidden mb-1">
                      <div
                        className={cn(
                          "h-full rounded-full progress-animate",
                          barColor
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="font-mono text-[10px] text-terminal-muted tabular-nums">
                      {formatCurrency(c.budget_spent ?? 0)} /{" "}
                      {formatCurrency(c.total_budget ?? 0)} ({pct}%)
                    </div>
                  </div>
                </td>

                {/* Trend */}
                <td className="px-3 py-2 align-middle">
                  <SparklineChart data={sparklineData[c.id] ?? []} />
                </td>

                {/* Platforms */}
                <td className="px-3 py-2 align-middle">
                  <div className="flex gap-1 flex-nowrap">
                    {(c.social_platforms ?? []).map((p) => (
                      <span
                        key={p}
                        className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-terminal-surface2 text-terminal-muted border border-terminal-border whitespace-nowrap"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </td>

                {/* Resources */}
                <td className="px-3 py-2 align-middle">
                  <div className="flex gap-1 flex-wrap max-w-[200px]">
                    {(c.resource_links ?? []).map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] px-1.5 py-0.5 rounded border border-terminal-border text-terminal-muted hover:text-gray-200 hover:border-terminal-muted transition-colors"
                      >
                        Link {i + 1}
                      </a>
                    ))}
                  </div>
                </td>

                {/* Status */}
                <td className="px-3 py-2 align-middle">
                  <span
                    className={cn(
                      "inline-block px-2 py-0.5 rounded text-[10px] font-semibold",
                      STATUS_STYLES[c.internal_status] ??
                        "bg-terminal-muted/20 text-terminal-muted"
                    )}
                  >
                    {c.internal_status}
                  </span>
                </td>

                {/* Account */}
                <td className="px-3 py-2 align-middle text-[11px] text-gray-300">
                  {account?.niche_name ?? "\u2014"}
                </td>

                {/* Action */}
                <td className="px-3 py-2 align-middle">
                  <Link
                    href={`/workspace?id=${c.id}`}
                    className="text-terminal-accent hover:text-terminal-accent-dim font-mono text-[11px] font-semibold transition-colors whitespace-nowrap"
                  >
                    &rarr; Manage
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
