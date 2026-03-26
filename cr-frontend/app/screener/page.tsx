"use client";

import { useState, useMemo } from "react";
import { useAppContext } from "@/context/AppContext";
import type { Campaign, FilterState } from "@/lib/types";
import Ticker from "@/components/ticker/Ticker";
import MarketStats from "@/components/screener/MarketStats";
import CategoryCards from "@/components/screener/CategoryCards";
import MarketSignals from "@/components/screener/MarketSignals";
import QuickFilters from "@/components/screener/QuickFilters";
import FilterBar from "@/components/screener/FilterBar";
import CampaignGrid from "@/components/screener/CampaignGrid";
import TrendModal from "@/components/screener/TrendModal";
import { CategoryCardsSkeleton, CampaignGridSkeleton } from "@/components/screener/Skeletons";

const DEFAULT_FILTERS: FilterState = {
  search: "",
  categories: new Set(),
  statuses: new Set(),
  platforms: new Set(),
  priceMin: 0,
  priceMax: Infinity,
  budgetMin: 0,
  budgetMax: Infinity,
  quickFilter: "all",
};

export default function ScreenerPage() {
  const { campaigns, analytics, accounts, signals, sparklineData, isLoading } = useAppContext();
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [signalFilter, setSignalFilter] = useState<string[] | null>(null);
  const [trendCampaignId, setTrendCampaignId] = useState<string | null>(null);

  const filteredCampaigns = useMemo(() => {
    let result = [...campaigns];

    // Apply quick filter first
    switch (filters.quickFilter) {
      case "highest-paying":
        result.sort(
          (a, b) =>
            (b.price_per_1k_views ?? 0) - (a.price_per_1k_views ?? 0)
        );
        result = result.slice(0, 20);
        break;
      case "new-today": {
        const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
        result = result.filter(
          (c) => new Date(c.first_scraped_at).getTime() >= dayAgo
        );
        break;
      }
      case "nearly-full":
        result = result.filter((c) => (c.progress_pct ?? 0) >= 80);
        break;
      case "has-resources":
        result = result.filter(
          (c) => c.resource_links && c.resource_links.length > 0
        );
        break;
    }

    // Apply filter state
    const search = filters.search.toLowerCase();
    result = result.filter((c) => {
      if (
        search &&
        !(c.title ?? "").toLowerCase().includes(search) &&
        !(c.brand ?? "").toLowerCase().includes(search)
      )
        return false;
      if (filters.categories.size && !filters.categories.has(c.category ?? ""))
        return false;
      if (
        filters.statuses.size &&
        !filters.statuses.has(c.internal_status ?? "")
      )
        return false;
      if (filters.platforms.size) {
        const cp = c.social_platforms ?? [];
        if (!cp.some((p) => filters.platforms.has(p))) return false;
      }
      if (
        (c.price_per_1k_views ?? 0) < filters.priceMin ||
        (c.price_per_1k_views ?? 0) > filters.priceMax
      )
        return false;
      if (
        (c.total_budget ?? 0) < filters.budgetMin ||
        (c.total_budget ?? 0) > filters.budgetMax
      )
        return false;
      return true;
    });

    // Signal filter
    if (signalFilter) {
      const ids = new Set(signalFilter);
      result = result.filter((c) => ids.has(c.id));
    }

    return result;
  }, [campaigns, filters, signalFilter]);

  const handleQuickFilter = (quickFilter: string) => {
    setFilters((prev) => ({ ...prev, quickFilter }));
  };

  if (isLoading) {
    return (
      <div className="flex flex-col h-full">
        <div className="h-10 bg-terminal-surface border-b border-terminal-border" />
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-16 bg-terminal-surface border border-terminal-border rounded skeleton-shimmer" />
            ))}
          </div>
          <CategoryCardsSkeleton />
          <CampaignGridSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <Ticker campaigns={campaigns} />
      <div className="p-6 space-y-6 overflow-y-auto flex-1">
        <MarketStats campaigns={campaigns} />
        <CategoryCards items={analytics} />
        <MarketSignals signals={signals} onSignalFilter={setSignalFilter} />
        <div className="flex items-center justify-between gap-4">
          <QuickFilters
            activeFilter={filters.quickFilter}
            onChange={handleQuickFilter}
          />
          <span className="text-terminal-muted text-xs font-mono">
            {filteredCampaigns.length} / {campaigns.length} campaigns
          </span>
        </div>
        <FilterBar
          campaigns={campaigns}
          filters={filters}
          onChange={setFilters}
        />
        <CampaignGrid campaigns={filteredCampaigns} accounts={accounts} sparklineData={sparklineData} onRowClick={setTrendCampaignId} />
      </div>
      {trendCampaignId && (
        <TrendModal
          campaignId={trendCampaignId}
          campaignTitle={campaigns.find((c) => c.id === trendCampaignId)?.title ?? undefined}
          signals={signals}
          onClose={() => setTrendCampaignId(null)}
        />
      )}
    </div>
  );
}
