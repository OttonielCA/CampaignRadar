"use client";

import type { OpticMessage } from "@/lib/types";
import PreviewEmbed from "./PreviewEmbed";

interface ChatMessageProps {
  message: OpticMessage;
}

export default function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";
  const isAssistant = message.role === "assistant";

  // Extract preview URLs from tool calls metadata
  const previews: { type: "video" | "image"; url: string }[] = [];
  if (message.tool_calls) {
    for (const tc of message.tool_calls) {
      try {
        const args = JSON.parse(tc.function.arguments);
        if (args.preview_url || args.download_url) {
          const url = args.preview_url || args.download_url;
          previews.push({
            type: url.endsWith(".webm") ? "video" : "image",
            url,
          });
        }
      } catch {
        // ignore parse errors
      }
    }
  }

  // User-uploaded images
  const attachments = message.attachments || [];

  return (
    <div className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      {/* Avatar */}
      <div
        className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${
          isUser
            ? "bg-terminal-surface2 text-terminal-muted"
            : "bg-terminal-accent/20 text-terminal-accent"
        }`}
      >
        <span className="text-xs font-mono">{isUser ? "U" : "◈"}</span>
      </div>

      {/* Content */}
      <div
        className={`max-w-[80%] space-y-2 ${isUser ? "items-end" : "items-start"}`}
      >
        {/* User-uploaded images */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((att, i) => (
              <img
                key={i}
                src={att.url}
                alt="Uploaded"
                className="max-w-[200px] max-h-[200px] rounded border border-terminal-border object-cover"
              />
            ))}
          </div>
        )}

        {/* Text content */}
        {message.content && (
          <div
            className={`px-3 py-2 rounded-lg text-sm leading-relaxed ${
              isUser
                ? "bg-terminal-accent/15 text-white"
                : "bg-terminal-surface border border-terminal-border/50 text-white/90"
            }`}
          >
            <MessageText text={message.content} />
          </div>
        )}

        {/* Inline previews */}
        {previews.map((p, i) => (
          <PreviewEmbed key={i} type={p.type} url={p.url} />
        ))}

        {/* Tool call indicators */}
        {isAssistant && message.tool_calls && message.tool_calls.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {message.tool_calls.map((tc, i) => (
              <span
                key={i}
                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-terminal-surface2/50 text-terminal-muted border border-terminal-border/30"
              >
                {tc.function.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MessageText({ text }: { text: string }) {
  // Basic markdown-like rendering: **bold**, `code`, newlines
  const parts = text.split(/(\*\*.*?\*\*|`[^`]+`|\n)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part === "\n") return <br key={i} />;
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={i} className="font-semibold text-terminal-accent">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={i}
              className="px-1 py-0.5 rounded bg-terminal-bg text-terminal-accent font-mono text-xs"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}
