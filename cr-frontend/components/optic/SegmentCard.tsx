"use client";

import type { OpticSegment } from "@/lib/types";
import { Film, ImageIcon, Check, AlertCircle, Clock } from "lucide-react";

interface SegmentCardProps {
  segment: OpticSegment;
  isCurrent: boolean;
}

const STATUS_CONFIG = {
  pending: { color: "text-terminal-muted", bg: "bg-terminal-muted/20", icon: Clock, label: "Pending" },
  rendered: { color: "text-blue-400", bg: "bg-blue-400/20", icon: Film, label: "Preview" },
  approved: { color: "text-emerald-400", bg: "bg-emerald-400/20", icon: Check, label: "Approved" },
  error: { color: "text-red-400", bg: "bg-red-400/20", icon: AlertCircle, label: "Error" },
};

export default function SegmentCard({ segment, isCurrent }: SegmentCardProps) {
  const status = STATUS_CONFIG[segment.status] || STATUS_CONFIG.pending;
  const StatusIcon = status.icon;
  const isRemotionType = segment.asset_type === "remotion";

  return (
    <div
      className={`p-2.5 rounded border transition-colors ${
        isCurrent
          ? "border-terminal-accent/60 bg-terminal-accent/5"
          : "border-terminal-border/30 hover:border-terminal-border"
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        <span className="text-[10px] font-mono text-terminal-muted">
          #{segment.segment_id}
        </span>
        <span className="flex items-center gap-1">
          {isRemotionType ? (
            <Film size={10} className="text-terminal-accent" />
          ) : (
            <ImageIcon size={10} className="text-purple-400" />
          )}
          <span className="text-[10px] font-mono text-terminal-muted">
            {segment.asset_type}
          </span>
        </span>
        <span
          className={`ml-auto flex items-center gap-1 text-[10px] font-mono ${status.color}`}
        >
          <StatusIcon size={10} />
          {status.label}
        </span>
      </div>

      <p className="text-xs text-white/70 line-clamp-2 leading-relaxed">
        {segment.text}
      </p>

      {segment.preview_url && (
        <div className="mt-1.5">
          {segment.preview_url.endsWith(".webm") ? (
            <video
              src={segment.preview_url}
              className="w-full h-12 rounded object-cover bg-terminal-bg"
              muted
              loop
              autoPlay
              playsInline
            />
          ) : (
            <img
              src={segment.preview_url}
              alt={`Segment ${segment.segment_id}`}
              className="w-full h-12 rounded object-cover"
            />
          )}
        </div>
      )}

      {segment.duration_seconds && (
        <span className="text-[9px] font-mono text-terminal-muted mt-1 block">
          {segment.duration_seconds.toFixed(1)}s
        </span>
      )}
    </div>
  );
}
