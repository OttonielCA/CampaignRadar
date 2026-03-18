"use client";

import { useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAppContext } from "@/context/AppContext";
import CampaignList from "@/components/workspace/CampaignList";
import CampaignDetail from "@/components/workspace/CampaignDetail";

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { campaigns, accounts, isLoading, refreshCampaigns } = useAppContext();

  const selectedId = searchParams.get("id");

  const setSelectedId = useCallback(
    (id: string) => {
      router.replace(`/workspace?id=${id}`, { scroll: false });
    },
    [router]
  );

  const selected = campaigns.find((c) => c.id === selectedId) ?? null;

  if (isLoading) {
    return (
      <div className="grid grid-cols-[320px_1fr] h-full overflow-hidden">
        {/* Left list skeleton */}
        <div className="border-r border-terminal-border bg-terminal-surface p-3 space-y-2">
          {[...Array(10)].map((_, i) => (
            <div key={i} className="p-3 rounded border border-terminal-border/50 space-y-2">
              <div className="h-3 w-3/4 rounded skeleton-shimmer" />
              <div className="h-2 w-1/2 rounded skeleton-shimmer" />
            </div>
          ))}
        </div>
        {/* Right detail skeleton */}
        <div className="p-6 space-y-4">
          <div className="h-6 w-1/3 rounded skeleton-shimmer" />
          <div className="h-4 w-1/4 rounded skeleton-shimmer" />
          <div className="h-32 w-full rounded skeleton-shimmer" />
          <div className="h-4 w-2/3 rounded skeleton-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[320px_1fr] h-full overflow-hidden">
      <CampaignList
        campaigns={campaigns}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
      <CampaignDetail
        campaign={selected}
        accounts={accounts}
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
          <div className="text-terminal-muted font-mono text-sm">Loading...</div>
        </div>
      }
    >
      <WorkspaceContent />
    </Suspense>
  );
}
