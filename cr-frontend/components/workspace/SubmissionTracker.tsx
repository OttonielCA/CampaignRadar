"use client";

import { useState, useEffect, useCallback } from "react";
import type { Submission } from "@/lib/types";
import {
  getSubmissions,
  createSubmission,
  updateSubmission,
  deleteSubmission,
} from "@/lib/api";
import { useToast } from "@/components/ui/Toast";

const PLATFORMS = ["TikTok", "YouTube", "Instagram", "X"];
const PAYMENT_STATUSES = ["pending", "approved", "paid", "rejected"];

interface SubmissionTrackerProps {
  campaignId: string;
  pricePerK: number;
}

export default function SubmissionTracker({
  campaignId,
  pricePerK,
}: SubmissionTrackerProps) {
  const { showToast } = useToast();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [url, setUrl] = useState("");
  const [platform, setPlatform] = useState("TikTok");
  const [views, setViews] = useState("");
  const [adding, setAdding] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const data = await getSubmissions(campaignId);
      setSubmissions(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  const handleAdd = async () => {
    if (!url.trim()) return;
    setAdding(true);
    try {
      await createSubmission({
        campaign_id: campaignId,
        submitted_url: url.trim(),
        platform,
        views_count: parseInt(views) || 0,
      });
      setUrl("");
      setViews("");
      showToast("Submission added", "success");
      await fetchData();
    } catch (err) {
      showToast(`Failed: ${err}`, "error");
    } finally {
      setAdding(false);
    }
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    try {
      await updateSubmission(id, { payment_status: newStatus });
      await fetchData();
    } catch (err) {
      showToast(`Update failed: ${err}`, "error");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this submission?")) return;
    try {
      await deleteSubmission(id);
      showToast("Submission deleted", "success");
      await fetchData();
    } catch (err) {
      showToast(`Delete failed: ${err}`, "error");
    }
  };

  // Summary calculations
  const earned = submissions
    .filter((s) => s.payment_status === "paid")
    .reduce((sum, s) => sum + (s.actual_payout ?? 0), 0);
  const pending = submissions
    .filter((s) => s.payment_status === "pending" || s.payment_status === "approved")
    .reduce((sum, s) => sum + (s.estimated_payout ?? 0), 0);

  return (
    <div>
      <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider mb-2">
        Submissions
      </h3>

      {/* Add form */}
      <div className="flex items-center gap-2 mb-3">
        <input
          type="text"
          placeholder="URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="flex-1 px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 placeholder:text-terminal-muted focus:outline-none focus:border-terminal-accent"
        />
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          className="px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 focus:outline-none focus:border-terminal-accent"
        >
          {PLATFORMS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <input
          type="number"
          placeholder="Views"
          value={views}
          onChange={(e) => setViews(e.target.value)}
          className="w-20 px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 placeholder:text-terminal-muted focus:outline-none focus:border-terminal-accent"
        />
        <button
          onClick={handleAdd}
          disabled={adding || !url.trim()}
          className="px-3 py-1 text-xs font-mono font-semibold bg-terminal-accent text-terminal-bg rounded hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {adding ? "..." : "ADD"}
        </button>
      </div>

      {/* Summary bar */}
      <div className="flex gap-4 text-[11px] font-mono text-terminal-muted mb-2">
        <span>{submissions.length} submitted</span>
        <span className="text-emerald-400">${earned.toFixed(2)} earned</span>
        <span className="text-amber-400">${pending.toFixed(2)} pending</span>
      </div>

      {/* Mini-table */}
      {loading ? (
        <div className="text-xs text-terminal-muted font-mono py-4 text-center">
          Loading...
        </div>
      ) : submissions.length === 0 ? (
        <div className="text-xs text-terminal-muted font-mono py-4 text-center">
          No submissions yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-terminal-muted text-[10px] uppercase tracking-wider border-b border-terminal-border">
                <th className="text-left py-1 pr-2">Platform</th>
                <th className="text-left py-1 pr-2">URL</th>
                <th className="text-right py-1 pr-2">Views</th>
                <th className="text-right py-1 pr-2">Est. Payout</th>
                <th className="text-left py-1 pr-2">Status</th>
                <th className="text-right py-1"></th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((s) => {
                const estPayout = ((s.views_count / 1000) * pricePerK).toFixed(2);
                return (
                  <tr
                    key={s.id}
                    className="border-b border-terminal-border/50"
                  >
                    <td className="py-1 pr-2 text-gray-300">{s.platform}</td>
                    <td className="py-1 pr-2 max-w-[180px] truncate">
                      <a
                        href={s.submitted_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-terminal-accent hover:underline"
                      >
                        {s.submitted_url}
                      </a>
                    </td>
                    <td className="py-1 pr-2 text-right text-gray-300 tabular-nums">
                      {s.views_count.toLocaleString()}
                    </td>
                    <td className="py-1 pr-2 text-right text-terminal-accent tabular-nums">
                      ${estPayout}
                    </td>
                    <td className="py-1 pr-2">
                      <select
                        value={s.payment_status}
                        onChange={(e) =>
                          handleStatusChange(s.id, e.target.value)
                        }
                        className="px-1 py-0.5 text-[10px] font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 focus:outline-none focus:border-terminal-accent"
                      >
                        {PAYMENT_STATUSES.map((ps) => (
                          <option key={ps} value={ps}>
                            {ps}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1 text-right">
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="text-red-400 hover:text-red-300 text-[10px] transition-colors"
                      >
                        DEL
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
