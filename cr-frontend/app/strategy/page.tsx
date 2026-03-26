"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { Send, Bot, User, Plus, Trash2, MessageSquare, RefreshCw } from "lucide-react";
import type { AgentMessage, UserProfile, StrategyConversation } from "@/lib/types";
import {
  listStrategyConversations,
  createStrategyConversation,
  getStrategyConversation,
  deleteStrategyConversation,
  sendStrategyMessage,
  fetchUserProfile,
  updateUserProfile,
  completeOnboarding,
} from "@/lib/api";

const QUICK_ACTIONS = [
  { label: "Best campaigns right now", prompt: "What are the best campaigns I should work on right now? Consider price, remaining budget, and my profile." },
  { label: "Niche opportunities", prompt: "Analyze the niches and tell me which ones have the best opportunity scores. Where should I focus?" },
  { label: "Budget signals", prompt: "What budget signals are you seeing? Any refills, price increases, or campaigns about to exhaust?" },
  { label: "Earnings strategy", prompt: "Based on my profile and the current market, create a weekly content plan to maximize my earnings." },
  { label: "Market overview", prompt: "Give me a complete overview of the current market: total budget, price ranges, platform distribution, and top categories." },
];

const INTERVIEW_QUESTIONS = [
  {
    key: "q1",
    text: "Hey! Before I can give you useful advice, I'd love to learn a bit about you.\nFirst — what's your name, and what made you sign up for CampaignRadar?",
    answerKeys: ["q1_name"],
  },
  {
    key: "q2",
    text: "Got it. Have you ever posted content on social media before — TikTok, YouTube, Instagram — or are you starting completely from scratch?",
    answerKeys: ["q2_has_accounts"],
    hasFollowUp: true,
    followUpText: "Which platforms, and roughly how many followers do you have?",
    followUpKey: "q2_details",
  },
  {
    key: "q3",
    text: "What tools do you have access to for editing videos? For example, CapCut on your phone, DaVinci Resolve, Premiere Pro — or nothing yet?",
    answerKeys: ["q3_tools"],
  },
  {
    key: "q4",
    text: "How many hours per week can you realistically put into this? Be honest — there's no wrong answer, it just helps me give you a realistic plan.",
    answerKeys: ["q4_hours"],
  },
  {
    key: "q5",
    text: "What's your goal with this? Pick the one that fits best:\nA) Make a bit of extra money on the side\nB) Eventually replace my income\nC) I run a business and want to scale content output\nD) Just exploring to see if it's worth it",
    answerKeys: ["q5_goal"],
  },
  {
    key: "q6",
    text: "What kind of content do you naturally watch the most? For example: business and motivation, gaming, music, beauty and lifestyle, fitness, finance, tech — or something else entirely?",
    answerKeys: ["q6_interests"],
  },
  {
    key: "q7",
    text: "Last one — anything else I should know about your situation? Any constraints, things you've tried before, or goals I haven't asked about yet?",
    answerKeys: ["q7_other"],
  },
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

function needsFollowUp(questionIndex: number, answer: string): boolean {
  if (questionIndex !== 1) return false; // Only Q2 has a follow-up
  const lower = answer.toLowerCase();
  return ["yes", "i have", "i do", "yeah", "yep", "yup"].some((kw) => lower.includes(kw));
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

  // Page mode
  type PageMode = "loading" | "onboarding" | "chat";
  const [mode, setMode] = useState<PageMode>("loading");

  // Onboarding state
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [awaitingFollowUp, setAwaitingFollowUp] = useState(false);
  const [onboardingAnswers, setOnboardingAnswers] = useState<Record<string, string>>({});
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [starterPlan, setStarterPlan] = useState<string | null>(null);
  const [onboardingMessages, setOnboardingMessages] = useState<AgentMessage[]>([]);

  // Conversation state
  const [conversations, setConversations] = useState<StrategyConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const initialSent = useRef(false);

  // Re-onboard confirm dialog
  const [showReOnboardConfirm, setShowReOnboardConfirm] = useState(false);

  // Load profile + conversations on mount
  useEffect(() => {
    fetchUserProfile()
      .then((p) => {
        if (p && p.onboarding_complete) {
          setMode("chat");
        } else {
          setMode("onboarding");
          // Auto-send Q1
          setOnboardingMessages([
            { role: "assistant", content: INTERVIEW_QUESTIONS[0].text },
          ]);
        }
      })
      .catch(() => {
        // No profile — start onboarding
        setMode("onboarding");
        setOnboardingMessages([
          { role: "assistant", content: INTERVIEW_QUESTIONS[0].text },
        ]);
      });

    listStrategyConversations()
      .then(setConversations)
      .catch(() => {});
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, onboardingMessages, loading, generatingPlan]);

  // Handle onboarding answer
  const handleOnboardingAnswer = useCallback(
    async (text: string) => {
      if (!text.trim() || generatingPlan) return;
      const answer = text.trim();

      // Add user message
      setOnboardingMessages((prev) => [...prev, { role: "user", content: answer }]);
      setInput("");

      const q = INTERVIEW_QUESTIONS[currentQuestion];

      if (awaitingFollowUp) {
        // This is the follow-up answer for Q2
        setOnboardingAnswers((prev) => ({
          ...prev,
          [q.followUpKey!]: answer,
          // Append details to the main answer
          q2_has_accounts: (prev.q2_has_accounts || "") + " | Details: " + answer,
        }));
        setAwaitingFollowUp(false);

        // Move to next question
        const nextQ = currentQuestion + 1;
        if (nextQ < INTERVIEW_QUESTIONS.length) {
          setCurrentQuestion(nextQ);
          setTimeout(() => {
            setOnboardingMessages((prev) => [
              ...prev,
              { role: "assistant", content: INTERVIEW_QUESTIONS[nextQ].text },
            ]);
          }, 500);
        }
        return;
      }

      // Store the answer
      const answerKey = q.answerKeys[0];
      const newAnswers = { ...onboardingAnswers, [answerKey]: answer };
      setOnboardingAnswers(newAnswers);

      // Check if Q2 needs follow-up
      if (q.hasFollowUp && needsFollowUp(currentQuestion, answer)) {
        setAwaitingFollowUp(true);
        setTimeout(() => {
          setOnboardingMessages((prev) => [
            ...prev,
            { role: "assistant", content: q.followUpText! },
          ]);
        }, 500);
        return;
      }

      // Move to next question or finish
      const nextQ = currentQuestion + 1;
      if (nextQ < INTERVIEW_QUESTIONS.length) {
        setCurrentQuestion(nextQ);
        setTimeout(() => {
          setOnboardingMessages((prev) => [
            ...prev,
            { role: "assistant", content: INTERVIEW_QUESTIONS[nextQ].text },
          ]);
        }, 500);
      } else {
        // Interview complete — generate starter plan
        setGeneratingPlan(true);
        try {
          const result = await completeOnboarding(newAnswers);
          setStarterPlan(result.plan);
        } catch (err) {
          setOnboardingMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content: `Sorry, I couldn't generate your starter plan. ${err instanceof Error ? err.message : "Please try again."}`,
            },
          ]);
        } finally {
          setGeneratingPlan(false);
        }
      }
    },
    [currentQuestion, awaitingFollowUp, onboardingAnswers, generatingPlan]
  );

  // Send message helper (chat mode)
  const sendMessage = useCallback(
    async (text: string, convId?: string | null) => {
      if (!text.trim() || loading) return;

      let conversationId = convId ?? activeConvId;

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
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== conversationId) return c;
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
    if (initialSent.current || mode !== "chat") return;
    const prompt = searchParams.get("prompt");
    const campaignId = searchParams.get("campaign_id");
    if (prompt) {
      initialSent.current = true;
      const fullPrompt = campaignId
        ? `${prompt}\n\nCampaign ID: ${campaignId}`
        : prompt;
      sendMessage(fullPrompt);
    }
  }, [searchParams, sendMessage, mode]);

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

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setInput("");
  };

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

  // Re-onboard handler
  const handleReOnboard = async () => {
    setShowReOnboardConfirm(false);
    try {
      await updateUserProfile({ onboarding_complete: false } as Partial<UserProfile>);
      window.location.reload();
    } catch {
      // silent
    }
  };

  // Switch from onboarding to chat after starter plan is shown
  const switchToChat = () => {
    setMode("chat");
    setOnboardingMessages([]);
    setStarterPlan(null);
  };

  // Determine which messages to show
  const displayMessages = mode === "onboarding" ? onboardingMessages : messages;

  if (mode === "loading") {
    return (
      <div className="flex items-center justify-center h-full text-terminal-muted font-mono text-sm">
        Loading...
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden relative">
      {/* Re-onboard confirmation dialog */}
      {showReOnboardConfirm && (
        <>
          <div className="absolute inset-0 bg-black/50 z-40" onClick={() => setShowReOnboardConfirm(false)} />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-terminal-surface border border-terminal-border rounded-lg p-6 w-96 shadow-2xl">
            <h3 className="text-sm font-mono font-semibold text-terminal-accent mb-3">Update Profile</h3>
            <p className="text-sm text-gray-300 mb-4">
              This will restart the setup interview and update your profile. Your chat history will be preserved. Continue?
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowReOnboardConfirm(false)}
                className="px-3 py-1.5 rounded border border-terminal-border text-xs font-mono text-terminal-muted hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleReOnboard}
                className="px-3 py-1.5 rounded bg-terminal-accent/20 border border-terminal-accent text-xs font-mono text-terminal-accent hover:bg-terminal-accent/30 transition-colors"
              >
                Restart Interview
              </button>
            </div>
          </div>
        </>
      )}

      {/* Left Sidebar — Conversations (chat mode only) */}
      {mode === "chat" && (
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
                      <div className="text-sm font-mono truncate">{conv.title}</div>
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
      )}

      {/* Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-terminal-border">
          <div className="flex items-center gap-2">
            <Bot size={18} className="text-terminal-accent" />
            <span className="text-sm font-mono font-semibold text-terminal-accent">
              {mode === "onboarding" ? "Strategy Advisor — Let's get you set up" : "Strategy Advisor"}
            </span>
          </div>
          {mode === "chat" && (
            <button
              onClick={() => setShowReOnboardConfirm(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-terminal-border text-xs font-mono text-terminal-muted hover:text-terminal-accent hover:border-terminal-accent transition-colors"
            >
              <RefreshCw size={14} />
              Update my profile
            </button>
          )}
        </div>

        {/* Onboarding progress indicator */}
        {mode === "onboarding" && !starterPlan && (
          <div className="flex items-center gap-2 px-5 py-3 border-b border-terminal-border">
            <span className="text-terminal-muted text-xs font-mono">Getting to know you</span>
            <div className="flex gap-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={i}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    i < currentQuestion
                      ? "bg-terminal-accent"
                      : i === currentQuestion
                        ? "bg-terminal-amber"
                        : "bg-terminal-border"
                  }`}
                />
              ))}
            </div>
            <span className="text-terminal-muted text-xs font-mono">
              {Math.min(currentQuestion + 1, 7)} of 7
            </span>
          </div>
        )}

        {/* Quick Actions (chat mode, no messages) */}
        {mode === "chat" && messages.length === 0 && (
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
          {mode === "chat" && messages.length === 0 && !loading && (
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

          {displayMessages.map((msg, i) => (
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

          {/* Generating plan loading state */}
          {generatingPlan && (
            <div className="flex gap-3 justify-start">
              <div className="shrink-0 w-8 h-8 rounded bg-terminal-accent/20 flex items-center justify-center">
                <Bot size={16} className="text-terminal-accent" />
              </div>
              <div className="bg-terminal-surface border border-terminal-border rounded-lg px-5 py-3">
                <div className="flex items-center gap-2 text-sm text-terminal-muted font-mono">
                  <div className="flex gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-terminal-accent animate-bounce" style={{ animationDelay: "0ms" }} />
                    <span className="w-2 h-2 rounded-full bg-terminal-accent animate-bounce" style={{ animationDelay: "150ms" }} />
                    <span className="w-2 h-2 rounded-full bg-terminal-accent animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                  <span>Generating your starter plan...</span>
                </div>
              </div>
            </div>
          )}

          {/* Starter Plan Card */}
          {starterPlan && (
            <div className="flex gap-3 justify-start">
              <div className="shrink-0 w-8 h-8 rounded bg-terminal-accent/20 flex items-center justify-center mt-1">
                <Bot size={16} className="text-terminal-accent" />
              </div>
              <div className="max-w-[85%]">
                <div className="border border-terminal-accent/30 rounded-lg p-4 bg-terminal-surface2 my-2">
                  <div className="text-terminal-accent text-xs font-mono mb-3 font-semibold tracking-wider">YOUR STARTER PLAN</div>
                  <div className="prose prose-invert prose-sm max-w-none [&_p]:my-1.5 [&_ul]:my-1.5 [&_ol]:my-1.5 [&_li]:my-0.5 [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm [&_h1]:text-terminal-accent [&_h2]:text-terminal-accent [&_h3]:text-terminal-accent [&_strong]:text-gray-100 [&_code]:text-terminal-amber [&_code]:bg-terminal-bg [&_code]:px-1 [&_code]:rounded text-sm leading-relaxed">
                    <ReactMarkdown>{starterPlan}</ReactMarkdown>
                  </div>
                  <div className="mt-4 pt-4 border-t border-terminal-border flex gap-2">
                    <Link href="/screener">
                      <button className="text-xs border border-terminal-border px-3 py-1.5 rounded text-terminal-muted hover:text-white hover:border-terminal-accent transition-colors font-mono">
                        View Screener
                      </button>
                    </Link>
                    <Link href="/workspace">
                      <button className="text-xs bg-terminal-accent text-black px-3 py-1.5 rounded font-medium hover:bg-terminal-accent-dim transition-colors font-mono">
                        Go to Workspace
                      </button>
                    </Link>
                    <button
                      onClick={switchToChat}
                      className="text-xs border border-terminal-accent px-3 py-1.5 rounded text-terminal-accent hover:bg-terminal-accent/20 transition-colors font-mono ml-auto"
                    >
                      Continue to Chat
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Typing indicator (chat mode) */}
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
        {!starterPlan && (
          <div className="border-t border-terminal-border p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (mode === "onboarding") {
                  handleOnboardingAnswer(input);
                } else {
                  sendMessage(input);
                }
              }}
              className="flex gap-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading || generatingPlan}
                placeholder={
                  mode === "onboarding"
                    ? "Type your answer..."
                    : "Ask about campaigns, niches, or strategy..."
                }
                className="flex-1 bg-terminal-bg border border-terminal-border rounded px-4 py-2.5 text-sm font-mono text-gray-200 focus:outline-none focus:border-terminal-accent disabled:opacity-50 placeholder:text-terminal-muted/50"
              />
              <button
                type="submit"
                disabled={loading || generatingPlan || !input.trim()}
                className="px-4 py-2.5 rounded bg-terminal-accent/20 border border-terminal-accent text-terminal-accent hover:bg-terminal-accent/30 transition-colors disabled:opacity-30"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
