"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { Send, Bot, User, Save, Settings, X, Plus, Trash2, MessageSquare } from "lucide-react";
import type { AgentMessage, UserProfile, StrategyConversation } from "@/lib/types";
import {
  listStrategyConversations,
  createStrategyConversation,
  getStrategyConversation,
  deleteStrategyConversation,
  sendStrategyMessage,
  fetchUserProfile,
  updateUserProfile,
} from "@/lib/api";

const PLATFORMS = ["TikTok", "YouTube", "Instagram", "X"] as const;

const QUICK_ACTIONS = [
  { label: "Best campaigns right now", prompt: "What are the best campaigns I should work on right now? Consider price, remaining budget, and my profile." },
  { label: "Niche opportunities", prompt: "Analyze the niches and tell me which ones have the best opportunity scores. Where should I focus?" },
  { label: "Budget signals", prompt: "What budget signals are you seeing? Any refills, price increases, or campaigns about to exhaust?" },
  { label: "Earnings strategy", prompt: "Based on my profile and the current market, create a weekly content plan to maximize my earnings." },
  { label: "Market overview", prompt: "Give me a complete overview of the current market: total budget, price ranges, platform distribution, and top categories." },
];

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function StrategyPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-full text-terminal-muted font-mono text-sm">Loading...</div>}>
      <StrategyPageInner />
    </Suspense>
  );
}

function StrategyPageInner() {
  const searchParams = useSearchParams();

  // Profile state
  const [profile, setProfile] = useState<Partial<UserProfile>>({
    content_hours_per_week: null,
    monthly_earnings_goal: null,
    preferred_platforms: [],
    content_style: null,
    notes: null,
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Conversation state
  const [conversations, setConversations] = useState<StrategyConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const initialSent = useRef(false);

  // Load profile + conversations on mount
  useEffect(() => {
    fetchUserProfile()
      .then((p) => { if (p && Object.keys(p).length > 0) setProfile(p); })
      .catch(() => {});
    listStrategyConversations()
      .then(setConversations)
      .catch(() => {});
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Send message helper
  const sendMessage = useCallback(
    async (text: string, convId?: string | null) => {
      if (!text.trim() || loading) return;

      let conversationId = convId ?? activeConvId;

      // Create conversation if needed
      if (!conversationId) {
        try {
          const conv = await createStrategyConversation();
          conversationId = conv.id;
          setActiveConvId(conv.id);
          setConversations((prev) => [conv, ...prev]);
        } catch {
          return;
        }
      }

      const userMsg: AgentMessage = { role: "user", content: text.trim() };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setLoading(true);

      try {
        const result = await sendStrategyMessage(conversationId, text.trim());
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: result.response },
        ]);
        // Update conversation title in sidebar (auto-title from first message)
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== conversationId) return c;
            // If still "New chat", update title to first message
            const newTitle = c.title === "New chat" ? text.trim().slice(0, 80) : c.title;
            return { ...c, title: newTitle, updated_at: new Date().toISOString() };
          })
        );
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Error: ${err instanceof Error ? err.message : "Failed to get response"}`,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [activeConvId, loading]
  );

  // Handle URL params (campaign_id + prompt)
  useEffect(() => {
    if (initialSent.current) return;
    const prompt = searchParams.get("prompt");
    const campaignId = searchParams.get("campaign_id");
    if (prompt) {
      initialSent.current = true;
      const fullPrompt = campaignId
        ? `${prompt}\n\nCampaign ID: ${campaignId}`
        : prompt;
      sendMessage(fullPrompt);
    }
  }, [searchParams, sendMessage]);

  // Load a conversation
  const loadConversation = async (id: string) => {
    if (id === activeConvId) return;
    setActiveConvId(id);
    setMessages([]);
    try {
      const data = await getStrategyConversation(id);
      setMessages(
        data.messages.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }))
      );
    } catch {
      // silent
    }
  };

  // New chat
  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setInput("");
  };

  // Delete conversation
  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteStrategyConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch {
      // silent
    }
  };

  // Save profile
  const saveProfile = async () => {
    setProfileSaving(true);
    try {
      await updateUserProfile(profile);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } catch {
      // silent
    } finally {
      setProfileSaving(false);
    }
  };

  const togglePlatform = (platform: string) => {
    const current = profile.preferred_platforms || [];
    const next = current.includes(platform)
      ? current.filter((p) => p !== platform)
      : [...current, platform];
    setProfile({ ...profile, preferred_platforms: next });
  };

  return (
    <div className="flex h-full overflow-hidden relative">
      {/* Settings Overlay */}
      {showSettings && (
        <>
          <div
            className="absolute inset-0 bg-black/50 z-40"
            onClick={() => setShowSettings(false)}
          />
          <div className="absolute right-0 top-0 bottom-0 w-80 bg-terminal-surface border-l border-terminal-border z-50 overflow-y-auto p-5 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-mono font-semibold text-terminal-accent uppercase tracking-wider">
                Creator Profile
              </h2>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1 rounded text-terminal-muted hover:text-white hover:bg-terminal-surface2 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-terminal-muted uppercase tracking-wider mb-1.5">
                  Hours/Week
                </label>
                <input
                  type="number"
                  min={0}
                  value={profile.content_hours_per_week ?? ""}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      content_hours_per_week: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-gray-200 focus:outline-none focus:border-terminal-accent"
                  placeholder="e.g. 20"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-terminal-muted uppercase tracking-wider mb-1.5">
                  Monthly Goal ($)
                </label>
                <input
                  type="number"
                  min={0}
                  value={profile.monthly_earnings_goal ?? ""}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      monthly_earnings_goal: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-gray-200 focus:outline-none focus:border-terminal-accent"
                  placeholder="e.g. 500"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-terminal-muted uppercase tracking-wider mb-1.5">
                  Platforms
                </label>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p}
                      onClick={() => togglePlatform(p)}
                      className={`px-3 py-1.5 rounded text-xs font-mono font-semibold border transition-colors ${
                        (profile.preferred_platforms || []).includes(p)
                          ? "bg-terminal-accent/20 border-terminal-accent text-terminal-accent"
                          : "bg-terminal-bg border-terminal-border text-terminal-muted hover:text-gray-200"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono text-terminal-muted uppercase tracking-wider mb-1.5">
                  Content Style
                </label>
                <input
                  type="text"
                  value={profile.content_style ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, content_style: e.target.value || null })
                  }
                  className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-gray-200 focus:outline-none focus:border-terminal-accent"
                  placeholder="e.g. talking head, voiceover"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-terminal-muted uppercase tracking-wider mb-1.5">
                  Notes
                </label>
                <textarea
                  value={profile.notes ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, notes: e.target.value || null })
                  }
                  rows={3}
                  className="w-full bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-gray-200 focus:outline-none focus:border-terminal-accent resize-none"
                  placeholder="Any additional context..."
                />
              </div>

              <button
                onClick={saveProfile}
                disabled={profileSaving}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded bg-terminal-accent/20 border border-terminal-accent text-terminal-accent text-sm font-mono font-semibold hover:bg-terminal-accent/30 transition-colors disabled:opacity-50"
              >
                <Save size={14} />
                {profileSaved ? "Saved!" : profileSaving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Left Sidebar — Conversations */}
      <div className="w-64 shrink-0 border-r border-terminal-border bg-terminal-surface flex flex-col">
        <div className="flex items-center justify-between px-3 py-3 border-b border-terminal-border">
          <span className="text-xs font-mono font-semibold text-terminal-muted uppercase tracking-wider">
            History
          </span>
          <button
            onClick={startNewChat}
            className="p-1.5 rounded text-terminal-muted hover:text-terminal-accent hover:bg-terminal-surface2 transition-colors"
            title="New chat"
          >
            <Plus size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="p-4 text-xs font-mono text-terminal-muted text-center">
              No conversations yet
            </div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => loadConversation(conv.id)}
                className={`w-full text-left px-3 py-2.5 border-b border-terminal-border/50 group transition-colors cursor-pointer ${
                  activeConvId === conv.id
                    ? "bg-terminal-surface2 text-terminal-accent"
                    : "text-gray-300 hover:bg-terminal-surface2/50"
                }`}
              >
                <div className="flex items-start gap-2">
                  <MessageSquare size={14} className="shrink-0 mt-0.5 opacity-50" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-mono truncate">
                      {conv.title}
                    </div>
                    <div className="text-[10px] font-mono text-terminal-muted mt-0.5">
                      {timeAgo(conv.updated_at)}
                    </div>
                  </div>
                  <button
                    onClick={(e) => handleDelete(conv.id, e)}
                    className="shrink-0 p-1 rounded opacity-0 group-hover:opacity-100 text-terminal-muted hover:text-red-400 transition-all"
                    title="Delete"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-terminal-border">
          <div className="flex items-center gap-2">
            <Bot size={18} className="text-terminal-accent" />
            <span className="text-sm font-mono font-semibold text-terminal-accent">Strategy Advisor</span>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-terminal-border text-xs font-mono text-terminal-muted hover:text-terminal-accent hover:border-terminal-accent transition-colors"
          >
            <Settings size={14} />
            Profile
          </button>
        </div>

        {/* Quick Actions */}
        {messages.length === 0 && (
          <div className="px-5 py-4 border-b border-terminal-border">
            <div className="text-xs font-mono text-terminal-muted uppercase tracking-wider mb-2.5">
              Quick Actions
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.label}
                  onClick={() => sendMessage(action.prompt)}
                  disabled={loading}
                  className="px-3 py-2 rounded border border-terminal-border bg-terminal-surface text-sm font-mono text-terminal-muted hover:text-terminal-accent hover:border-terminal-accent transition-colors disabled:opacity-50"
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {messages.length === 0 && !loading && (
            <div className="flex items-center justify-center h-full">
              <div className="text-center text-terminal-muted font-mono">
                <Bot size={40} className="mx-auto mb-3 opacity-50" />
                <div className="text-base">Strategy Advisor</div>
                <div className="text-sm mt-1">
                  Ask me about campaigns, niches, or earnings strategy
                </div>
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <div className="shrink-0 w-8 h-8 rounded bg-terminal-accent/20 flex items-center justify-center mt-1">
                  <Bot size={16} className="text-terminal-accent" />
                </div>
              )}
              <div
                className={`max-w-[75%] rounded-lg px-4 py-3 ${
                  msg.role === "user"
                    ? "bg-terminal-surface2 border-l-2 border-teal-500 text-gray-200 text-sm font-mono"
                    : "bg-terminal-surface border border-terminal-border text-gray-300"
                }`}
              >
                {msg.role === "assistant" ? (
                  <div className="prose prose-invert prose-sm max-w-none [&_p]:my-1.5 [&_ul]:my-1.5 [&_ol]:my-1.5 [&_li]:my-0.5 [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm [&_h1]:text-terminal-accent [&_h2]:text-terminal-accent [&_h3]:text-terminal-accent [&_strong]:text-gray-100 [&_code]:text-terminal-amber [&_code]:bg-terminal-bg [&_code]:px-1 [&_code]:rounded text-sm leading-relaxed">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                ) : (
                  <span>{msg.content}</span>
                )}
              </div>
              {msg.role === "user" && (
                <div className="shrink-0 w-8 h-8 rounded bg-terminal-surface2 flex items-center justify-center mt-1">
                  <User size={16} className="text-terminal-muted" />
                </div>
              )}
            </div>
          ))}

          {/* Typing indicator */}
          {loading && (
            <div className="flex gap-3 justify-start">
              <div className="shrink-0 w-8 h-8 rounded bg-terminal-accent/20 flex items-center justify-center">
                <Bot size={16} className="text-terminal-accent" />
              </div>
              <div className="bg-terminal-surface border border-terminal-border rounded-lg px-5 py-3">
                <div className="flex gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-terminal-muted animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 rounded-full bg-terminal-muted animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 rounded-full bg-terminal-muted animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Input */}
        <div className="border-t border-terminal-border p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Ask about campaigns, niches, or strategy..."
              className="flex-1 bg-terminal-bg border border-terminal-border rounded px-4 py-2.5 text-sm font-mono text-gray-200 focus:outline-none focus:border-terminal-accent disabled:opacity-50 placeholder:text-terminal-muted/50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded bg-terminal-accent/20 border border-terminal-accent text-terminal-accent hover:bg-terminal-accent/30 transition-colors disabled:opacity-30"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
