"use client";

import { useRouter } from "next/navigation";
import { Brain } from "lucide-react";

interface AgentContextCardProps {
  campaignId: string;
}

const PROMPTS = [
  { label: "Should I work on this?", prompt: "Should I work on this campaign? Analyze the price, remaining budget, competition signals, and tell me if it's worth my time." },
  { label: "Analyze the budget", prompt: "Analyze the budget trends and signals for this campaign. Is the budget being refilled? Is it about to exhaust?" },
  { label: "What content works here?", prompt: "Based on this campaign's category, niche, and platform requirements, what type of content would perform best?" },
];

export default function AgentContextCard({ campaignId }: AgentContextCardProps) {
  const router = useRouter();

  const navigate = (prompt: string) => {
    const params = new URLSearchParams({
      campaign_id: campaignId,
      prompt,
    });
    router.push(`/strategy?${params.toString()}`);
  };

  return (
    <div className="bg-terminal-surface border border-terminal-border rounded p-3">
      <div className="flex items-center gap-2 mb-2">
        <Brain size={14} className="text-terminal-accent" />
        <span className="text-[10px] font-mono font-semibold text-terminal-accent uppercase tracking-wider">
          Strategy Advisor
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PROMPTS.map((p) => (
          <button
            key={p.label}
            onClick={() => navigate(p.prompt)}
            className="px-2 py-1 rounded text-[10px] font-mono border border-terminal-border text-terminal-muted hover:text-terminal-accent hover:border-terminal-accent transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
