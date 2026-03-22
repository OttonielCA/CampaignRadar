"use client";

import type { OpticMessage, OpticPlan } from "@/lib/types";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import QuickActions from "./QuickActions";

interface ChatPanelProps {
  messages: OpticMessage[];
  isLoading: boolean;
  error: string | null;
  onSendMessage: (text: string, images?: File[]) => Promise<void>;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  plan: OpticPlan | null;
}

export default function ChatPanel({
  messages,
  isLoading,
  error,
  onSendMessage,
  messagesEndRef,
  plan,
}: ChatPanelProps) {
  // Filter out system and tool_result messages for display
  const visibleMessages = messages.filter(
    (m) => m.role === "user" || m.role === "assistant"
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="h-12 flex items-center px-4 border-b border-terminal-border bg-terminal-surface shrink-0">
        <span className="text-terminal-accent font-mono font-semibold text-sm">
          ◈ Optic
        </span>
        <span className="text-terminal-muted font-mono text-xs ml-2">
          B-Roll Creative Studio
        </span>
        {isLoading && (
          <span className="ml-auto text-terminal-accent text-xs font-mono animate-pulse">
            thinking...
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {visibleMessages.length === 0 && !isLoading && (
          <div className="flex items-center justify-center h-full text-terminal-muted font-mono text-sm">
            Start a conversation with Optic...
          </div>
        )}
        {visibleMessages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="w-7 h-7 rounded bg-terminal-accent/20 flex items-center justify-center shrink-0">
              <span className="text-terminal-accent text-xs">◈</span>
            </div>
            <div className="flex gap-1 pt-2">
              <span className="w-2 h-2 rounded-full bg-terminal-accent/50 animate-bounce" />
              <span className="w-2 h-2 rounded-full bg-terminal-accent/50 animate-bounce [animation-delay:0.15s]" />
              <span className="w-2 h-2 rounded-full bg-terminal-accent/50 animate-bounce [animation-delay:0.3s]" />
            </div>
          </div>
        )}
        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded text-red-400 text-sm font-mono">
            {error}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Actions */}
      <QuickActions onSend={onSendMessage} plan={plan} />

      {/* Input */}
      <ChatInput onSend={onSendMessage} isLoading={isLoading} />
    </div>
  );
}
