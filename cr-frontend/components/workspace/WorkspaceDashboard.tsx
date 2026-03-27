"use client";

import type { Campaign, Account, BudgetSnapshot } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";
import ManagementControls from "./ManagementControls";
import SubmissionTracker from "./SubmissionTracker";
import PayoutCalculator from "./PayoutCalculator";
import AgentContextCard from "./AgentContextCard";
import CampaignInfoPanel from "./CampaignInfoPanel";
import TrendLineChart from "@/components/screener/TrendLineChart";
import BudgetDonut from "./BudgetDonut";

interface WorkspaceDashboardProps {
  campaign: Campaign | null;
  accounts: Account[];
  sparklineData: BudgetSnapshot[];
  onCampaignUpdate: () => void;
}

export default function WorkspaceDashboard({
  campaign,
  accounts,
  sparklineData,
  onCampaignUpdate,
}: WorkspaceDashboardProps) {
  if (!campaign) {
    return <EmptyDashboard />;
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
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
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

      {/* Stats Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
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

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        <div className="xl:col-span-3 bg-terminal-surface border border-terminal-border rounded p-4">
          <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider mb-3">
            Budget Trend
          </h3>
          {sparklineData.length >= 2 ? (
            <TrendLineChart data={sparklineData} />
          ) : (
            <div className="h-96 flex items-center justify-center">
              <div className="text-xs text-terminal-muted/50 font-mono">
                Not enough data for trends yet
              </div>
            </div>
          )}
        </div>
        <div className="xl:col-span-1 bg-terminal-surface border border-terminal-border rounded p-4">
          <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider mb-3">
            Budget Split
          </h3>
          <div className="h-48">
            <BudgetDonut spent={spent} remaining={Math.max(0, remaining)} />
          </div>
          <div className="mt-3 space-y-1">
            <div className="flex items-center gap-2 text-[10px] font-mono">
              <div className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-terminal-muted">Spent</span>
              <span className="ml-auto text-gray-300 tabular-nums">
                {formatCurrency(spent)}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-mono">
              <div className="w-2 h-2 rounded-full bg-terminal-accent" />
              <span className="text-terminal-muted">Remaining</span>
              <span className="ml-auto text-gray-300 tabular-nums">
                {formatCurrency(Math.max(0, remaining))}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Strategy Advisor */}
      <AgentContextCard campaignId={campaign.id} />

      {/* Management + Info */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-terminal-surface border border-terminal-border rounded p-4">
          <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider mb-3">
            Management
          </h3>
          <ManagementControls
            campaign={campaign}
            accounts={accounts}
            onSave={onCampaignUpdate}
          />
        </div>
        <div className="bg-terminal-surface border border-terminal-border rounded p-4">
          <CampaignInfoPanel campaign={campaign} />
        </div>
      </div>

      {/* Submissions */}
      <div className="bg-terminal-surface border border-terminal-border rounded p-4">
        <SubmissionTracker campaignId={campaign.id} pricePerK={price} />
      </div>

      {/* Payout Calculator */}
      <div className="bg-terminal-surface border border-terminal-border rounded p-4">
        <PayoutCalculator initialPrice={price} />
      </div>
    </div>
  );
}

function EmptyDashboard() {
  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Empty Header */}
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded border-2 border-dashed border-terminal-border/50 flex items-center justify-center text-terminal-muted/40 text-lg">
          ?
        </div>
        <div>
          <div className="text-lg font-semibold text-terminal-muted/40 font-mono">
            No campaign selected
          </div>
          <div className="text-xs text-terminal-muted/30 font-mono mt-1">
            Search and add a campaign above to get started
          </div>
        </div>
      </div>

      {/* Empty Stats Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {["Price/1K", "Total Budget", "Spent", "Remaining"].map((label) => (
          <div
            key={label}
            className="border-2 border-dashed border-terminal-border/30 rounded p-3"
          >
            <div className="text-[10px] text-terminal-muted/40 font-mono uppercase tracking-wider mb-1">
              {label}
            </div>
            <div className="text-sm font-mono font-bold text-terminal-muted/20 tabular-nums">
              --
            </div>
          </div>
        ))}
      </div>

      {/* Empty Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        <div className="xl:col-span-3 border-2 border-dashed border-terminal-border/30 rounded p-4">
          <div className="text-xs font-mono text-terminal-muted/40 uppercase tracking-wider mb-3">
            Budget Trend
          </div>
          <div className="h-96 flex items-center justify-center">
            <div className="text-center">
              <div className="text-2xl text-terminal-muted/20 mb-2">
                {"\u2248"}
              </div>
              <div className="text-xs text-terminal-muted/30 font-mono">
                Select a campaign to view trends
              </div>
            </div>
          </div>
        </div>
        <div className="xl:col-span-1 border-2 border-dashed border-terminal-border/30 rounded p-4">
          <div className="text-xs font-mono text-terminal-muted/40 uppercase tracking-wider mb-3">
            Budget Split
          </div>
          <div className="h-48 flex items-center justify-center">
            <div className="w-28 h-28 rounded-full border-2 border-dashed border-terminal-border/20" />
          </div>
        </div>
      </div>

      {/* Empty Management + Info */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="border-2 border-dashed border-terminal-border/30 rounded p-4">
          <div className="text-xs font-mono text-terminal-muted/40 uppercase tracking-wider mb-3">
            Management
          </div>
          <div className="space-y-3">
            {["Status", "Account", "Actions"].map((f) => (
              <div key={f}>
                <div className="text-[10px] text-terminal-muted/30 font-mono mb-1">
                  {f}
                </div>
                <div className="h-8 border border-dashed border-terminal-border/20 rounded" />
              </div>
            ))}
          </div>
        </div>
        <div className="border-2 border-dashed border-terminal-border/30 rounded p-4">
          <div className="text-xs font-mono text-terminal-muted/40 uppercase tracking-wider mb-3">
            Description
          </div>
          <div className="space-y-2">
            <div className="h-3 w-3/4 rounded bg-terminal-border/10" />
            <div className="h-3 w-1/2 rounded bg-terminal-border/10" />
            <div className="h-3 w-2/3 rounded bg-terminal-border/10" />
          </div>
        </div>
      </div>

      {/* Empty Submissions */}
      <div className="border-2 border-dashed border-terminal-border/30 rounded p-4">
        <div className="text-xs font-mono text-terminal-muted/40 uppercase tracking-wider mb-3">
          Submissions
        </div>
        <div className="text-xs text-terminal-muted/30 font-mono text-center py-6">
          No submissions to display
        </div>
      </div>

      {/* Empty Payout */}
      <div className="border-2 border-dashed border-terminal-border/30 rounded p-4">
        <div className="text-xs font-mono text-terminal-muted/40 uppercase tracking-wider mb-3">
          Payout Calculator
        </div>
        <div className="text-xs text-terminal-muted/30 font-mono text-center py-6">
          Add a campaign to calculate payouts
        </div>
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
