"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { fetchCampaignSnapshots } from "@/lib/api";
import type { BudgetSnapshot, Signal } from "@/lib/types";

const LineChart = dynamic(
  () => import("./TrendLineChart"),
  { ssr: false, loading: () => <div className="h-64 flex items-center justify-center text-terminal-muted text-xs">Loading chart...</div> },
);

interface TrendModalProps {
  campaignId: string;
  campaignTitle?: string;
  signals: Signal[];
  onClose: () => void;
}

export default function TrendModal({
  campaignId,
  campaignTitle,
  signals,
  onClose,
}: TrendModalProps) {
  const [data, setData] = useState<BudgetSnapshot[] | null>(null);
  const lastGoodData = useRef<BudgetSnapshot[] | null>(null);

  useEffect(() => {
    let cancelled = false;

    const doFetch = () => {
      fetchCampaignSnapshots(campaignId, 30)
        .then((snaps) => {
          if (!cancelled) {
            setData(snaps);
            lastGoodData.current = snaps;
          }
        })
        .catch(() => {
          // On error, keep showing stale data
        });
    };

    doFetch();
    const interval = setInterval(doFetch, 60_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [campaignId]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose],
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const displayData = data ?? lastGoodData.current;
  const campaignSignals = signals.filter((s) => s.campaign_id === campaignId);
  const latest = displayData && displayData.length > 0 ? displayData[displayData.length - 1] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-terminal-bg border border-terminal-border rounded-lg shadow-2xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-terminal-border">
          <div>
            <h3 className="text-sm font-semibold text-gray-200">
              {campaignTitle ?? "Campaign"} — Budget Trend
            </h3>
            <span className="text-[10px] text-terminal-muted font-mono">
              {campaignId}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-terminal-muted hover:text-gray-200 text-lg leading-none transition-colors"
          >
            ×
          </button>
        </div>

        {/* Chart */}
        <div className="p-4">
          {displayData === null ? (
            <div className="h-64 flex items-center justify-center text-terminal-muted text-xs">
              Loading...
            </div>
          ) : displayData.length < 2 ? (
            <div className="h-64 flex items-center justify-center text-terminal-muted text-xs">
              Not enough data yet (need 2+ snapshots)
            </div>
          ) : (
            <LineChart data={displayData} />
          )}
        </div>

        {/* Current state */}
        {latest && (
          <div className="px-4 pb-3">
            <div className="text-[10px] uppercase tracking-wider text-terminal-muted font-semibold mb-1">
              Current State
            </div>
            <div className="grid grid-cols-4 gap-2 text-xs">
              <div className="p-2 rounded bg-terminal-surface border border-terminal-border">
                <div className="text-terminal-muted text-[10px]">Budget</div>
                <div className="font-mono text-gray-200">
                  ${latest.total_budget?.toLocaleString() ?? "—"}
                </div>
              </div>
              <div className="p-2 rounded bg-terminal-surface border border-terminal-border">
                <div className="text-terminal-muted text-[10px]">Spent</div>
                <div className="font-mono text-gray-200">
                  ${latest.budget_spent?.toLocaleString() ?? "—"}
                </div>
              </div>
              <div className="p-2 rounded bg-terminal-surface border border-terminal-border">
                <div className="text-terminal-muted text-[10px]">Progress</div>
                <div className="font-mono text-gray-200">
                  {latest.progress_pct ?? 0}%
                </div>
              </div>
              <div className="p-2 rounded bg-terminal-surface border border-terminal-border">
                <div className="text-terminal-muted text-[10px]">Price/1K</div>
                <div className="font-mono text-gray-200">
                  ${latest.price_per_1k_views?.toFixed(2) ?? "—"}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Signals */}
        {campaignSignals.length > 0 && (
          <div className="px-4 pb-3">
            <div className="text-[10px] uppercase tracking-wider text-terminal-muted font-semibold mb-1">
              Active Signals
            </div>
            <div className="flex flex-wrap gap-1">
              {campaignSignals.map((s, i) => (
                <span
                  key={i}
                  className="text-[10px] px-2 py-0.5 rounded-full border border-terminal-border bg-terminal-surface2/50 text-gray-300"
                >
                  {s.type.replace("_", " ")}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="p-4 border-t border-terminal-border">
          <Link
            href={`/workspace?id=${campaignId}`}
            className="text-terminal-accent hover:text-terminal-accent-dim font-mono text-xs font-semibold transition-colors"
          >
            → Manage Campaign
          </Link>
        </div>
      </div>
    </div>
  );
}
