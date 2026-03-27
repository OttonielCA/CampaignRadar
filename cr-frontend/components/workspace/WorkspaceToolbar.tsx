"use client";

import type { Campaign } from "@/lib/types";
import CampaignPicker from "./CampaignPicker";
import WorkspaceTabs from "./WorkspaceTabs";

interface WorkspaceToolbarProps {
  campaigns: Campaign[];
  pinnedIds: string[];
  activeId: string | null;
  onAddCampaign: (id: string) => void;
  onSelectCampaign: (id: string) => void;
  onRemoveCampaign: (id: string) => void;
}

export default function WorkspaceToolbar({
  campaigns,
  pinnedIds,
  activeId,
  onAddCampaign,
  onSelectCampaign,
  onRemoveCampaign,
}: WorkspaceToolbarProps) {
  return (
    <div className="sticky top-0 z-10 bg-terminal-bg border-b border-terminal-border px-4 py-3 space-y-2 flex-shrink-0">
      <div className="flex items-center gap-3">
        <h1 className="text-sm font-mono font-semibold text-gray-200 flex-shrink-0">
          Workspace
        </h1>
        <CampaignPicker
          campaigns={campaigns}
          pinnedIds={pinnedIds}
          onSelect={onAddCampaign}
        />
      </div>
      <WorkspaceTabs
        campaigns={campaigns}
        pinnedIds={pinnedIds}
        activeId={activeId}
        onSelect={onSelectCampaign}
        onRemove={onRemoveCampaign}
      />
    </div>
  );
}
