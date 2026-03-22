"use client";

import { useState } from "react";
import type { Signal, SignalType } from "@/lib/types";
import { cn } from "@/lib/utils";

const SIGNAL_CONFIG: Record<
  SignalType,
  { label: string; bg: string; text: string; border: string }
> = {
  refill: {
    label: "budget refills",
    bg: "bg-amber-500/15",
    text: "text-amber-400",
    border: "border-amber-500/30",
  },
  price_increase: {
    label: "price increases",
    bg: "bg-emerald-500/15",
    text: "text-emerald-400",
    border: "border-emerald-500/30",
  },
  exhaustion: {
    label: "near exhaustion",
    bg: "bg-red-500/15",
    text: "text-red-400",
    border: "border-red-500/30",
  },
  consistent: {
    label: "consistent",
    bg: "bg-teal-500/15",
    text: "text-teal-400",
    border: "border-teal-500/30",
  },
};

interface MarketSignalsProps {
  signals: Signal[];
  onSignalFilter: (campaignIds: string[] | null) => void;
}

export default function MarketSignals({
  signals,
  onSignalFilter,
}: MarketSignalsProps) {
  const [activeType, setActiveType] = useState<SignalType | null>(null);

  if (signals.length === 0) return null;

  const grouped = signals.reduce(
    (acc, s) => {
      acc[s.type] = acc[s.type] || [];
      acc[s.type].push(s);
      return acc;
    },
    {} as Record<SignalType, Signal[]>,
  );

  const handlePillClick = (type: SignalType) => {
    if (activeType === type) {
      setActiveType(null);
      onSignalFilter(null);
    } else {
      setActiveType(type);
      const ids = grouped[type].map((s) => s.campaign_id);
      onSignalFilter(ids);
    }
  };

  return (
    <div className="space-y-2">
      {/* Pills row */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] uppercase tracking-wider text-terminal-muted font-semibold">
          Signals
        </span>
        {(Object.keys(SIGNAL_CONFIG) as SignalType[]).map((type) => {
          const count = grouped[type]?.length ?? 0;
          if (count === 0) return null;
          const cfg = SIGNAL_CONFIG[type];
          const active = activeType === type;
          return (
            <button
              key={type}
              onClick={() => handlePillClick(type)}
              className={cn(
                "px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer",
                cfg.bg,
                cfg.text,
                cfg.border,
                active && "ring-1 ring-offset-1 ring-offset-terminal-bg",
                active && cfg.border.replace("border-", "ring-"),
              )}
            >
              {count} {cfg.label}
            </button>
          );
        })}
        {activeType && (
          <button
            onClick={() => {
              setActiveType(null);
              onSignalFilter(null);
            }}
            className="text-[10px] text-terminal-muted hover:text-gray-300 transition-colors"
          >
            clear
          </button>
        )}
      </div>
    </div>
  );
}
