"use client";

import type { OpticPlan } from "@/lib/types";

interface QuickActionsProps {
  onSend: (text: string) => Promise<void>;
  plan: OpticPlan | null;
}

const ACTIONS = [
  { label: "Show plan", message: "Show me the current plan overview" },
  { label: "Approve", message: "Approve the current segment and move to the next one" },
  { label: "Next", message: "Let's move on to the next segment" },
  { label: "Redo", message: "Redo the current segment with a different approach" },
  { label: "Export all", message: "Export all approved segments at full quality" },
];

export default function QuickActions({ onSend, plan }: QuickActionsProps) {
  if (!plan) return null;

  return (
    <div className="px-3 py-2 border-t border-terminal-border/50 flex flex-wrap gap-1.5">
      {ACTIONS.map((action) => (
        <button
          key={action.label}
          onClick={() => onSend(action.message)}
          className="px-2.5 py-1 text-[11px] font-mono rounded border border-terminal-border/50 text-terminal-muted hover:text-terminal-accent hover:border-terminal-accent/50 transition-colors"
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
