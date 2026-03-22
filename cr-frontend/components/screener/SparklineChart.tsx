"use client";

import type { BudgetSnapshot } from "@/lib/types";

interface SparklineChartProps {
  data: BudgetSnapshot[];
}

export default function SparklineChart({ data }: SparklineChartProps) {
  if (!data || data.length < 2) return null;

  const values = data.map((d) => d.budget_spent ?? 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const w = 80;
  const h = 16;
  const padding = 1;

  const points = values
    .map((v, i) => {
      const x = padding + (i / (values.length - 1)) * (w - padding * 2);
      const y = h - padding - ((v - min) / range) * (h - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const lastValue = values[values.length - 1];
  const firstValue = values[0];
  const color = lastValue > firstValue ? "#10b981" : "#ef4444";

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="opacity-70 hover:opacity-100 transition-opacity"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
