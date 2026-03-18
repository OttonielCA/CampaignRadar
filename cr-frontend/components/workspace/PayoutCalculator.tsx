"use client";

import { useState, useEffect } from "react";

const VIEW_TIERS = [1_000, 5_000, 10_000, 50_000, 100_000];

interface PayoutCalculatorProps {
  initialPrice: number;
}

export default function PayoutCalculator({ initialPrice }: PayoutCalculatorProps) {
  const [price, setPrice] = useState(initialPrice);

  useEffect(() => {
    setPrice(initialPrice);
  }, [initialPrice]);

  return (
    <div>
      <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider mb-2">
        Payout Calculator
      </h3>
      <div className="flex items-center gap-2 mb-3">
        <label className="text-[11px] text-terminal-muted font-mono">$/1K:</label>
        <input
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
          className="w-24 px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 focus:outline-none focus:border-terminal-accent tabular-nums"
        />
      </div>
      <table className="w-full text-xs font-mono">
        <thead>
          <tr className="text-terminal-muted text-[10px] uppercase tracking-wider">
            <th className="text-left py-1">Views</th>
            <th className="text-right py-1">Payout</th>
          </tr>
        </thead>
        <tbody>
          {VIEW_TIERS.map((views) => (
            <tr key={views} className="border-t border-terminal-border/50">
              <td className="py-1 text-gray-300 tabular-nums">
                {views.toLocaleString()}
              </td>
              <td className="py-1 text-right text-terminal-accent tabular-nums">
                ${((views / 1000) * price).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
