"use client";

import { cn } from "@/lib/utils";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "highest-paying", label: "\uD83D\uDD25 Highest Paying" },
  { key: "new-today", label: "\u26A1 New Today" },
  { key: "nearly-full", label: "\u23F3 Nearly Full" },
  { key: "has-resources", label: "\u2705 Has Resources" },
] as const;

interface QuickFiltersProps {
  activeFilter: string;
  onChange: (filter: string) => void;
}

export default function QuickFilters({
  activeFilter,
  onChange,
}: QuickFiltersProps) {
  return (
    <div className="flex gap-2">
      {FILTERS.map((f) => (
        <button
          key={f.key}
          onClick={() => onChange(f.key)}
          className={cn(
            "px-3 py-1.5 rounded text-xs font-mono transition-colors",
            activeFilter === f.key
              ? "bg-terminal-accent text-black font-bold"
              : "border border-terminal-border text-terminal-muted hover:text-white hover:border-terminal-muted"
          )}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}
