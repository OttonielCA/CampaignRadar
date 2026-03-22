"use client";

import type { OpticPlan } from "@/lib/types";
import SegmentCard from "./SegmentCard";

interface PlanPanelProps {
  plan: OpticPlan | null;
  currentSegmentIndex: number | null;
}

export default function PlanPanel({ plan, currentSegmentIndex }: PlanPanelProps) {
  if (!plan) return null;

  const segments = plan.segments || [];
  const approved = segments.filter((s) => s.status === "approved").length;

  return (
    <div className="w-[280px] border-r border-terminal-border bg-terminal-surface flex flex-col h-full shrink-0">
      {/* Header */}
      <div className="p-3 border-b border-terminal-border">
        <h3 className="text-xs font-mono font-semibold text-terminal-accent uppercase tracking-wider">
          B-Roll Plan
        </h3>
        <p className="text-[10px] font-mono text-terminal-muted mt-1">
          {approved}/{segments.length} segments approved
        </p>
        {/* Progress bar */}
        <div className="mt-2 h-1 bg-terminal-bg rounded-full overflow-hidden">
          <div
            className="h-full bg-terminal-accent rounded-full transition-all duration-300"
            style={{
              width: segments.length
                ? `${(approved / segments.length) * 100}%`
                : "0%",
            }}
          />
        </div>
      </div>

      {/* Segments */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {segments.map((segment) => (
          <SegmentCard
            key={segment.segment_id}
            segment={segment}
            isCurrent={segment.segment_id === currentSegmentIndex}
          />
        ))}
        {segments.length === 0 && (
          <div className="p-4 text-center text-terminal-muted text-xs font-mono">
            No segments yet
          </div>
        )}
      </div>
    </div>
  );
}
