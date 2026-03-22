"use client";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
} from "chart.js";
import { Line } from "react-chartjs-2";
import type { BudgetSnapshot } from "@/lib/types";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

interface TrendLineChartProps {
  data: BudgetSnapshot[];
}

export default function TrendLineChart({ data }: TrendLineChartProps) {
  const labels = data.map((d) => d.date);

  const chartData = {
    labels,
    datasets: [
      {
        label: "Total Budget",
        data: data.map((d) => d.total_budget),
        borderColor: "#14b8a6",
        borderDash: [5, 3],
        borderWidth: 1.5,
        pointRadius: 0,
        tension: 0.3,
        yAxisID: "y",
      },
      {
        label: "Budget Spent",
        data: data.map((d) => d.budget_spent),
        borderColor: "#f59e0b",
        borderWidth: 2,
        pointRadius: 2,
        pointBackgroundColor: "#f59e0b",
        tension: 0.3,
        yAxisID: "y",
      },
      {
        label: "Price/1K Views",
        data: data.map((d) => d.price_per_1k_views),
        borderColor: "#e5e7eb",
        borderWidth: 1,
        pointRadius: 0,
        tension: 0.3,
        yAxisID: "y1",
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index" as const,
      intersect: false,
    },
    plugins: {
      legend: {
        position: "top" as const,
        labels: {
          color: "#9ca3af",
          font: { size: 10 },
          boxWidth: 12,
        },
      },
      tooltip: {
        backgroundColor: "#1a1a2e",
        titleColor: "#e5e7eb",
        bodyColor: "#d1d5db",
        borderColor: "#374151",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        ticks: { color: "#6b7280", font: { size: 9 } },
        grid: { color: "rgba(55,65,81,0.3)" },
      },
      y: {
        type: "linear" as const,
        position: "left" as const,
        ticks: { color: "#6b7280", font: { size: 9 } },
        grid: { color: "rgba(55,65,81,0.3)" },
      },
      y1: {
        type: "linear" as const,
        position: "right" as const,
        ticks: { color: "#6b7280", font: { size: 9 } },
        grid: { drawOnChartArea: false },
      },
    },
  };

  return (
    <div className="h-64">
      <Line data={chartData} options={options} />
    </div>
  );
}
