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
import type { Campaign, AnalyticsItem, Account } from "@/lib/types";
import {
  fetchCampaigns as apiFetchCampaigns,
  fetchAnalytics as apiFetchAnalytics,
  fetchAccounts as apiFetchAccounts,
} from "@/lib/api";

interface AppContextValue {
  campaigns: Campaign[];
  accounts: Account[];
  analytics: AnalyticsItem[];
  lastScrapeTime: Date | null;
  isLoading: boolean;
  refreshCampaigns: () => Promise<void>;
  refreshAnalytics: () => Promise<void>;
  refreshAccounts: () => Promise<void>;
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
    }, 60_000);
    return () => clearInterval(id);
  }, [refreshCampaigns, refreshAnalytics]);

  useEffect(() => {
    setIsLoading(true);
    Promise.all([refreshCampaigns(), refreshAnalytics(), refreshAccounts()])
      .finally(() => setIsLoading(false));
  }, [refreshCampaigns, refreshAnalytics, refreshAccounts]);

  return (
    <AppContext.Provider
      value={{
        campaigns,
        accounts,
        analytics,
        lastScrapeTime,
        isLoading,
        refreshCampaigns,
        refreshAnalytics,
        refreshAccounts,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
