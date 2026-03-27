"use client";

import { useCallback, useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppContext } from "@/context/AppContext";
import WorkspaceToolbar from "@/components/workspace/WorkspaceToolbar";
import WorkspaceDashboard from "@/components/workspace/WorkspaceDashboard";

const STORAGE_KEY = "workspace-pinned";

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { campaigns, accounts, sparklineData, isLoading, refreshCampaigns } =
    useAppContext();

  const selectedId = searchParams.get("id");

  // Pinned campaign IDs — persisted in localStorage
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const saved =
        typeof window !== "undefined"
          ? localStorage.getItem(STORAGE_KEY)
          : null;
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Sync pinned IDs to localStorage on change
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pinnedIds));
  }, [pinnedIds]);

  // If navigated with ?id= and that campaign isn't pinned yet, auto-pin it
  const pinnedRef = useRef(pinnedIds);
  pinnedRef.current = pinnedIds;

  useEffect(() => {
    if (
      selectedId &&
      campaigns.some((c) => c.id === selectedId) &&
      !pinnedRef.current.includes(selectedId)
    ) {
      setPinnedIds((prev) =>
        prev.includes(selectedId) ? prev : [...prev, selectedId]
      );
    }
  }, [selectedId, campaigns]);

  // Filter out stale pinned IDs (campaigns that no longer exist)
  useEffect(() => {
    if (campaigns.length === 0) return;
    const validIds = new Set(campaigns.map((c) => c.id));
    setPinnedIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [campaigns]);

  const setSelectedId = useCallback(
    (id: string) => {
      router.replace(`/workspace?id=${id}`, { scroll: false });
    },
    [router]
  );

  const handleAddCampaign = useCallback(
    (id: string) => {
      setPinnedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setSelectedId(id);
    },
    [setSelectedId]
  );

  const handleRemoveCampaign = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const next = prev.filter((p) => p !== id);
        return next;
      });
      // Navigate after state update, not inside the updater
      if (id === selectedId) {
        const currentPinned = pinnedRef.current;
        const next = currentPinned.filter((p) => p !== id);
        const idx = currentPinned.indexOf(id);
        const nextId = next[Math.min(idx, next.length - 1)];
        if (nextId) {
          router.replace(`/workspace?id=${nextId}`, { scroll: false });
        } else {
          router.replace("/workspace", { scroll: false });
        }
      }
    },
    [selectedId, router]
  );

  const selected = campaigns.find((c) => c.id === selectedId) ?? null;
  const campaignSparkline = selected
    ? sparklineData[selected.id] ?? []
    : [];

  if (isLoading) {
    return (
      <div className="flex flex-col h-full">
        {/* Toolbar skeleton */}
        <div className="border-b border-terminal-border px-4 py-3 space-y-2">
          <div className="flex items-center gap-3">
            <div className="h-5 w-20 rounded skeleton-shimmer" />
            <div className="h-8 w-80 rounded skeleton-shimmer" />
          </div>
        </div>
        {/* Dashboard skeleton */}
        <div className="flex-1 p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded skeleton-shimmer" />
            <div className="space-y-2">
              <div className="h-5 w-48 rounded skeleton-shimmer" />
              <div className="h-3 w-32 rounded skeleton-shimmer" />
            </div>
          </div>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-16 rounded skeleton-shimmer" />
            ))}
          </div>
          <div className="h-96 rounded skeleton-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <WorkspaceToolbar
        campaigns={campaigns}
        pinnedIds={pinnedIds}
        activeId={selectedId}
        onAddCampaign={handleAddCampaign}
        onSelectCampaign={setSelectedId}
        onRemoveCampaign={handleRemoveCampaign}
      />
      <WorkspaceDashboard
        campaign={selected}
        accounts={accounts}
        sparklineData={campaignSparkline}
        onCampaignUpdate={refreshCampaigns}
      />
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-full">
          <div className="text-terminal-muted font-mono text-sm">
            Loading...
          </div>
        </div>
      }
    >
      <WorkspaceContent />
    </Suspense>
  );
}
