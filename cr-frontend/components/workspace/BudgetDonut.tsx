"use client";

import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
} from "chart.js";
import { Doughnut } from "react-chartjs-2";

ChartJS.register(ArcElement, Tooltip);

interface BudgetDonutProps {
  spent: number;
  remaining: number;
}

export default function BudgetDonut({ spent, remaining }: BudgetDonutProps) {
  const total = spent + remaining;
  const pct = total > 0 ? Math.round((spent / total) * 100) : 0;

  const data = {
    labels: ["Spent", "Remaining"],
    datasets: [
      {
        data: [spent, remaining],
        backgroundColor: ["#f59e0b", "#00d4aa"],
        borderColor: ["#f59e0b", "#00d4aa"],
        borderWidth: 1,
        hoverOffset: 4,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "70%",
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#1a1a2e",
        titleColor: "#e5e7eb",
        bodyColor: "#d1d5db",
        borderColor: "#374151",
        borderWidth: 1,
        callbacks: {
          label: (ctx: { label: string; raw: unknown }) => {
            const val = ctx.raw as number;
            return ` ${ctx.label}: $${val >= 1000 ? (val / 1000).toFixed(1) + "K" : val.toFixed(0)}`;
          },
        },
      },
    },
  };

  return (
    <div className="relative h-full flex flex-col items-center justify-center">
      <div className="w-full h-full max-w-[200px] max-h-[200px]">
        <Doughnut data={data} options={options} />
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="text-center">
          <div className="text-lg font-mono font-bold text-gray-200 tabular-nums">
            {pct}%
          </div>
          <div className="text-[9px] font-mono text-terminal-muted uppercase">
            spent
          </div>
        </div>
      </div>
    </div>
  );
}
