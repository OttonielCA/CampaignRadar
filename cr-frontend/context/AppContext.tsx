"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import type { Campaign, AnalyticsItem, Account, Signal, BudgetSnapshot } from "@/lib/types";
import {
  fetchCampaigns as apiFetchCampaigns,
  fetchAnalytics as apiFetchAnalytics,
  fetchAccounts as apiFetchAccounts,
  fetchSignals as apiFetchSignals,
  fetchAllSnapshots as apiFetchAllSnapshots,
} from "@/lib/api";

interface AppContextValue {
  campaigns: Campaign[];
  accounts: Account[];
  analytics: AnalyticsItem[];
  signals: Signal[];
  sparklineData: Record<string, BudgetSnapshot[]>;
  lastScrapeTime: Date | null;
  isLoading: boolean;
  refreshCampaigns: () => Promise<void>;
  refreshAnalytics: () => Promise<void>;
  refreshAccounts: () => Promise<void>;
  refreshSignals: () => Promise<void>;
  refreshSparklines: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used within AppProvider");
  return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsItem[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [sparklineData, setSparklineData] = useState<Record<string, BudgetSnapshot[]>>({});
  const [isLoading, setIsLoading] = useState(true);

  const refreshCampaigns = useCallback(async () => {
    const data = await apiFetchCampaigns();
    setCampaigns(data);
  }, []);

  const refreshAnalytics = useCallback(async () => {
    const data = await apiFetchAnalytics();
    setAnalytics(data);
  }, []);

  const refreshAccounts = useCallback(async () => {
    const data = await apiFetchAccounts();
    setAccounts(data);
  }, []);

  const refreshSignals = useCallback(async () => {
    const data = await apiFetchSignals();
    setSignals(data);
  }, []);

  const refreshSparklines = useCallback(async () => {
    const data = await apiFetchAllSnapshots(14);
    setSparklineData(data);
  }, []);

  const lastScrapeTime = useMemo(() => {
    if (campaigns.length === 0) return null;
    const latest = campaigns.reduce((max, c) =>
      c.scraped_at > max ? c.scraped_at : max, campaigns[0].scraped_at);
    return new Date(latest);
  }, [campaigns]);

  // Auto-refresh every 60s to stay in sync with backend-driven scrapes
  useEffect(() => {
    const id = setInterval(() => {
      refreshCampaigns();
      refreshAnalytics();
      refreshSignals();
      refreshSparklines();
    }, 60_000);
    return () => clearInterval(id);
  }, [refreshCampaigns, refreshAnalytics, refreshSignals, refreshSparklines]);

  useEffect(() => {
    setIsLoading(true);
    Promise.all([refreshCampaigns(), refreshAnalytics(), refreshAccounts(), refreshSignals(), refreshSparklines()])
      .finally(() => setIsLoading(false));
  }, [refreshCampaigns, refreshAnalytics, refreshAccounts, refreshSignals, refreshSparklines]);

  return (
    <AppContext.Provider
      value={{
        campaigns,
        accounts,
        analytics,
        signals,
        sparklineData,
        lastScrapeTime,
        isLoading,
        refreshCampaigns,
        refreshAnalytics,
        refreshAccounts,
        refreshSignals,
        refreshSparklines,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
