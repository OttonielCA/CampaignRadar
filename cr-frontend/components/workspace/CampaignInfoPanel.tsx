"use client";

import type { Campaign } from "@/lib/types";

interface CampaignInfoPanelProps {
  campaign: Campaign;
}

export default function CampaignInfoPanel({ campaign }: CampaignInfoPanelProps) {
  const richResources = campaign.resources_json ?? [];
  const plainLinks = campaign.resource_links ?? [];
  const requirements = campaign.requirements ?? [];

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider">
        Description
      </h3>
      {campaign.description ? (
        <div className="text-xs text-gray-300 leading-relaxed max-h-40 overflow-y-auto whitespace-pre-wrap">
          {campaign.description}
        </div>
      ) : (
        <div className="text-xs text-terminal-muted">No description.</div>
      )}

      {richResources.length > 0 && (
        <div>
          <h4 className="text-[10px] text-terminal-muted font-mono uppercase tracking-wider mb-1.5">
            Resources
          </h4>
          <div className="flex gap-1.5 flex-wrap">
            {richResources.map((r, i) => (
              <a
                key={i}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border border-terminal-border text-terminal-muted hover:text-gray-200 hover:border-terminal-muted transition-colors font-mono"
                title={r.url}
              >
                <span className="text-terminal-accent">
                  {r.platform === "youtube"
                    ? "\u25B6"
                    : r.platform === "google_drive"
                    ? "\u25C6"
                    : r.platform === "instagram"
                    ? "\u25CE"
                    : "\u25C7"}
                </span>
                {r.label || r.platform || `Resource ${i + 1}`}
              </a>
            ))}
          </div>
        </div>
      )}

      {richResources.length === 0 && plainLinks.length > 0 && (
        <div>
          <h4 className="text-[10px] text-terminal-muted font-mono uppercase tracking-wider mb-1">
            Resources
          </h4>
          <div className="flex gap-1.5 flex-wrap">
            {plainLinks.map((url, i) => (
              <a
                key={i}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] px-2 py-0.5 rounded border border-terminal-border text-terminal-muted hover:text-gray-200 hover:border-terminal-muted transition-colors font-mono"
              >
                Resource {i + 1}
              </a>
            ))}
          </div>
        </div>
      )}

      {requirements.length > 0 && (
        <div>
          <h4 className="text-[10px] text-terminal-muted font-mono uppercase tracking-wider mb-1.5">
            Requirements
          </h4>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {requirements.map((req, i) => (
              <div
                key={i}
                className="text-xs text-gray-300 leading-relaxed bg-terminal-surface2 rounded px-2.5 py-1.5 border border-terminal-border/50"
              >
                <div className="flex items-start gap-1.5">
                  <span className="text-terminal-accent mt-px shrink-0">
                    {"\u2022"}
                  </span>
                  <span className="whitespace-pre-wrap">{req.text}</span>
                </div>
                <div className="flex gap-1.5 mt-1">
                  {req.is_mandatory && (
                    <span className="text-[9px] px-1 py-0.5 rounded bg-red-500/20 text-red-400 font-semibold">
                      Required
                    </span>
                  )}
                  {req.platform && (
                    <span className="text-[9px] px-1 py-0.5 rounded bg-terminal-surface text-terminal-muted border border-terminal-border">
                      {req.platform}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
