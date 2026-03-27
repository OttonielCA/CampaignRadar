"use client";

import type { Campaign } from "@/lib/types";
import { X } from "lucide-react";

interface WorkspaceTabsProps {
  campaigns: Campaign[];
  pinnedIds: string[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
}

export default function WorkspaceTabs({
  campaigns,
  pinnedIds,
  activeId,
  onSelect,
  onRemove,
}: WorkspaceTabsProps) {
  if (pinnedIds.length === 0) return null;

  const pinnedCampaigns = pinnedIds
    .map((id) => campaigns.find((c) => c.id === id))
    .filter(Boolean) as Campaign[];

  if (pinnedCampaigns.length === 0) return null;

  return (
    <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-1">
      {pinnedCampaigns.map((c) => {
        const isActive = c.id === activeId;
        return (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`group flex items-center gap-2 px-3 py-1.5 rounded text-xs font-mono transition-colors flex-shrink-0 border ${
              isActive
                ? "bg-terminal-surface2 border-terminal-accent/50 text-terminal-accent"
                : "bg-terminal-surface border-terminal-border text-terminal-muted hover:text-gray-300 hover:border-terminal-muted/50"
            }`}
          >
            {c.thumbnail_url ? (
              <img
                src={c.thumbnail_url}
                alt=""
                className="w-4 h-4 rounded object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-4 h-4 rounded bg-terminal-surface2 flex items-center justify-center text-[8px] flex-shrink-0">
                C
              </div>
            )}
            <span className="truncate max-w-[120px]">
              {c.title ?? "Untitled"}
            </span>
            <span
              onClick={(e) => {
                e.stopPropagation();
                onRemove(c.id);
              }}
              className="opacity-0 group-hover:opacity-100 hover:text-red-400 transition-opacity cursor-pointer"
            >
              <X className="w-3 h-3" />
            </span>
          </button>
        );
      })}
    </div>
  );
}
