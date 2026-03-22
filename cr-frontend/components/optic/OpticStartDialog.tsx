"use client";

import { useState, useEffect } from "react";
import { useAppContext } from "@/context/AppContext";
import { getOpticConversations } from "@/lib/api";
import type { OpticConversation } from "@/lib/types";

const STYLE_OPTIONS = [
  { value: "business_clean", label: "Business / Corporate" },
  { value: "beauty_soft", label: "Beauty / Skincare" },
  { value: "tech_dark", label: "Tech / SaaS" },
  { value: "fitness_bold", label: "Fitness / Health" },
  { value: "gaming_neon", label: "Gaming / Esports" },
  { value: "food_warm", label: "Food / Cooking" },
  { value: "finance_trust", label: "Finance / Crypto" },
  { value: "lifestyle_vibrant", label: "Lifestyle / Travel" },
  { value: "education_clear", label: "Education / Courses" },
  { value: "music_creative", label: "Music / Entertainment" },
];

interface OpticStartDialogProps {
  initialCampaignId?: string;
  onStart: (data: {
    campaign_id: string;
    caption_text: string;
    niche_style?: string;
    custom_style_prompt?: string;
  }) => void;
  onResume: (conversationId: string) => void;
  isLoading: boolean;
}

export default function OpticStartDialog({
  initialCampaignId,
  onStart,
  onResume,
  isLoading,
}: OpticStartDialogProps) {
  const { campaigns } = useAppContext();
  const [campaignId, setCampaignId] = useState(initialCampaignId ?? "");
  const [captionText, setCaptionText] = useState("");
  const [nicheStyle, setNicheStyle] = useState("business_clean");
  const [existingConversations, setExistingConversations] = useState<OpticConversation[]>([]);

  useEffect(() => {
    if (campaignId) {
      getOpticConversations(campaignId)
        .then(setExistingConversations)
        .catch(() => setExistingConversations([]));
    }
  }, [campaignId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignId || !captionText.trim()) return;
    onStart({
      campaign_id: campaignId,
      caption_text: captionText,
      niche_style: nicheStyle,
    });
  };

  return (
    <div className="w-full max-w-xl p-6 bg-terminal-surface border border-terminal-border rounded-lg">
      <div className="flex items-center gap-2 mb-6">
        <span className="text-2xl">◈</span>
        <h2 className="text-lg font-mono font-semibold text-terminal-accent">
          Optic — B-Roll Studio
        </h2>
      </div>

      {existingConversations.length > 0 && (
        <div className="mb-6 p-3 border border-terminal-border/50 rounded bg-terminal-surface2/30">
          <p className="text-xs font-mono text-terminal-muted mb-2">
            Resume existing session:
          </p>
          {existingConversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => onResume(conv.id)}
              className="w-full text-left p-2 rounded hover:bg-terminal-surface2/50 transition-colors text-sm"
            >
              <span className="text-terminal-accent font-mono">
                {conv.status}
              </span>
              <span className="text-terminal-muted ml-2">
                {new Date(conv.created_at).toLocaleDateString()}
              </span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-mono text-terminal-muted mb-1">
            Campaign
          </label>
          <select
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-terminal-accent"
          >
            <option value="">Select campaign...</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title ?? c.brand ?? c.id}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-mono text-terminal-muted mb-1">
            Captions (SRT or plain text)
          </label>
          <textarea
            value={captionText}
            onChange={(e) => setCaptionText(e.target.value)}
            rows={8}
            placeholder="Paste your video captions here..."
            className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-white placeholder:text-terminal-muted/50 resize-y focus:outline-none focus:border-terminal-accent"
          />
        </div>

        <div>
          <label className="block text-xs font-mono text-terminal-muted mb-1">
            Visual Style
          </label>
          <select
            value={nicheStyle}
            onChange={(e) => setNicheStyle(e.target.value)}
            className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-terminal-accent"
          >
            {STYLE_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={isLoading || !campaignId || !captionText.trim()}
          className="w-full py-2.5 bg-terminal-accent text-terminal-bg font-mono font-semibold text-sm rounded hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isLoading ? "Starting Optic..." : "Start Session"}
        </button>
      </form>
    </div>
  );
}
