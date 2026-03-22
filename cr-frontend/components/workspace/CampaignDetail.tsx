"use client";

import type { Campaign, Account } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";
import ManagementControls from "./ManagementControls";
import SubmissionTracker from "./SubmissionTracker";
import PayoutCalculator from "./PayoutCalculator";
import AgentContextCard from "./AgentContextCard";

const STATUS_STYLES: Record<string, string> = {
  new: "bg-terminal-muted/20 text-terminal-muted",
  in_progress: "bg-amber-500/20 text-amber-400",
  completed: "bg-emerald-500/20 text-emerald-400",
  rejected: "bg-red-500/20 text-red-400",
};

interface CampaignDetailProps {
  campaign: Campaign | null;
  accounts: Account[];
  onCampaignUpdate: () => void;
}

export default function CampaignDetail({
  campaign,
  accounts,
  onCampaignUpdate,
}: CampaignDetailProps) {
  if (!campaign) {
    return (
      <div className="flex-1 flex items-center justify-center h-full">
        <div className="text-center text-terminal-muted font-mono">
          <div className="text-4xl mb-2">{"\u25C8"}</div>
          <div className="text-sm">Select a campaign to view details</div>
        </div>
      </div>
    );
  }

  const price = campaign.price_per_1k_views ?? 0;
  const budget = campaign.total_budget ?? 0;
  const spent = campaign.budget_spent ?? 0;
  const remaining = budget - spent;
  const pct =
    campaign.progress_pct ??
    (budget > 0 ? Math.round((spent / budget) * 100) : 0);
  const barColor =
    pct > 80 ? "bg-red-500" : pct > 50 ? "bg-amber-500" : "bg-emerald-500";
  const crUrl = `https://contentrewards.com/discover/${encodeURIComponent(campaign.id)}`;

  return (
    <div className="flex-1 h-full overflow-y-auto p-6 space-y-6">
      {/* 0. Strategy Advisor */}
      <AgentContextCard campaignId={campaign.id} />

      {/* 1. Header */}
      <div className="flex items-start gap-4">
        {campaign.thumbnail_url ? (
          <img
            src={campaign.thumbnail_url}
            alt=""
            className="w-12 h-12 object-cover rounded flex-shrink-0"
          />
        ) : (
          <div className="w-12 h-12 rounded bg-terminal-surface2 flex items-center justify-center text-terminal-muted text-lg flex-shrink-0">
            C
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-gray-100 truncate">
            {campaign.title ?? "\u2014"}
          </h2>
          <div className="text-xs text-terminal-muted font-mono">
            {campaign.brand ?? ""}
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {campaign.category && (
              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-terminal-surface2 text-terminal-amber border border-terminal-border">
                {campaign.category}
              </span>
            )}
            {campaign.sub_niche && (
              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-terminal-surface2 text-terminal-muted border border-terminal-border">
                {campaign.sub_niche}
              </span>
            )}
            {(campaign.social_platforms ?? []).map((p) => (
              <span
                key={p}
                className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-terminal-surface2 text-terminal-muted border border-terminal-border"
              >
                {p}
              </span>
            ))}
            <a
              href={crUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] font-mono text-terminal-accent hover:underline"
            >
              CR Link &rarr;
            </a>
          </div>
        </div>
      </div>

      {/* 2. Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        <StatBox label="Price/1K" value={`$${price.toFixed(2)}`} accent />
        <StatBox label="Total Budget" value={formatCurrency(budget)} />
        <div className="bg-terminal-surface border border-terminal-border rounded p-3">
          <div className="text-[10px] text-terminal-muted font-mono uppercase tracking-wider mb-1">
            Spent
          </div>
          <div className="text-sm font-mono font-bold text-gray-200 tabular-nums">
            {formatCurrency(spent)}
          </div>
          <div className="mt-1.5 bg-terminal-surface2 rounded-full h-1.5 overflow-hidden">
            <div
              className={cn("h-full rounded-full", barColor)}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="text-[10px] text-terminal-muted font-mono mt-0.5 tabular-nums">
            {pct}%
          </div>
        </div>
        <StatBox label="Remaining" value={formatCurrency(remaining)} />
      </div>

      {/* 3. Management Controls */}
      <div className="bg-terminal-surface border border-terminal-border rounded p-4">
        <ManagementControls
          campaign={campaign}
          accounts={accounts}
          onSave={onCampaignUpdate}
        />
      </div>

      {/* 4. Description + Resources */}
      <div className="bg-terminal-surface border border-terminal-border rounded p-4 space-y-3">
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
        {(campaign.resource_links ?? []).length > 0 && (
          <div>
            <h4 className="text-[10px] text-terminal-muted font-mono uppercase tracking-wider mb-1">
              Resources
            </h4>
            <div className="flex gap-1.5 flex-wrap">
              {(campaign.resource_links ?? []).map((url, i) => (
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
      </div>

      {/* 5. Submission Tracker + Payout Calculator */}
      <div className="bg-terminal-surface border border-terminal-border rounded p-4">
        <SubmissionTracker campaignId={campaign.id} pricePerK={price} />
      </div>

      <div className="bg-terminal-surface border border-terminal-border rounded p-4">
        <PayoutCalculator initialPrice={price} />
      </div>
    </div>
  );
}

function StatBox({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="bg-terminal-surface border border-terminal-border rounded p-3">
      <div className="text-[10px] text-terminal-muted font-mono uppercase tracking-wider mb-1">
        {label}
      </div>
      <div
        className={cn(
          "text-sm font-mono font-bold tabular-nums",
          accent ? "text-terminal-accent" : "text-gray-200"
        )}
      >
        {value}
      </div>
    </div>
  );
}
