import type {
  Campaign,
  AnalyticsItem,
  Account,
  PollResult,
  Submission,
  OpticSessionResponse,
  OpticChatResponse,
  OpticConversation,
  OpticUploadResult,
  Signal,
  BudgetSnapshot,
  UserProfile,
  StrategyConversation,
  StrategyMessage,
} from "./types";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, options);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json();
}

export const fetchCampaigns = () => apiFetch<Campaign[]>("/api/campaigns");

export const fetchAnalytics = () => apiFetch<AnalyticsItem[]>("/api/analytics");

export const fetchAccounts = () => apiFetch<Account[]>("/api/accounts");

export const pollForNew = () => apiFetch<PollResult>("/api/poll");

export const updateCampaign = (id: string, fields: Partial<Campaign>) =>
  apiFetch<{ ok: boolean }>(`/api/campaigns/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });

export const createAccount = (niche_name: string, platform: string) =>
  apiFetch<Account>("/api/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ niche_name, platform }),
  });

export const createSubmission = (data: {
  campaign_id: string;
  account_id?: string | null;
  submitted_url: string;
  platform: string;
  views_count?: number;
  notes?: string | null;
}) =>
  apiFetch<Submission>("/api/submissions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

export const getSubmissions = (campaignId: string) =>
  apiFetch<Submission[]>(`/api/submissions/${campaignId}`);

export const updateSubmission = (id: string, fields: Partial<Submission>) =>
  apiFetch<Submission>(`/api/submissions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });

export const deleteSubmission = (id: string) =>
  apiFetch<{ ok: boolean }>(`/api/submissions/${id}`, {
    method: "DELETE",
  });

// ── Optic API ──────────────────────────────────────────────────────

export const startOpticSession = (data: {
  campaign_id: string;
  caption_text: string;
  niche_style?: string;
  custom_style_prompt?: string;
}) =>
  apiFetch<OpticSessionResponse>("/api/optic/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

export const sendOpticMessage = (data: {
  conversation_id: string;
  message: string;
  image_urls?: string[];
}) =>
  apiFetch<OpticChatResponse>("/api/optic/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

export const getOpticConversations = (campaignId: string) =>
  apiFetch<OpticConversation[]>(`/api/optic/conversations/${campaignId}`);

export const getOpticConversation = (conversationId: string) =>
  apiFetch<OpticChatResponse>(`/api/optic/conversation/${conversationId}`);

export const pollRenderStatus = (assetId: string) =>
  apiFetch<Record<string, unknown>>(`/api/optic/render-status/${assetId}`);

export const exportOpticPlan = (clipPlanId: string) =>
  apiFetch<{ exports: Record<string, unknown>[]; count: number }>(
    `/api/optic/export/${clipPlanId}`,
    { method: "POST" }
  );

// ── Budget Intelligence API ─────────────────────────────────────

export const fetchSignals = () => apiFetch<Signal[]>("/api/signals");

export const fetchAllSnapshots = (days = 14) =>
  apiFetch<Record<string, BudgetSnapshot[]>>(`/api/snapshots?days=${days}`);

export const fetchCampaignSnapshots = (campaignId: string, days = 30) =>
  apiFetch<BudgetSnapshot[]>(`/api/snapshots/${campaignId}?days=${days}`);

// ── Strategy Agent API ───────────────────────────────────────────

export const listStrategyConversations = () =>
  apiFetch<StrategyConversation[]>("/api/agent/conversations");

export const createStrategyConversation = (title?: string) =>
  apiFetch<StrategyConversation>("/api/agent/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });

export const getStrategyConversation = (id: string) =>
  apiFetch<{ conversation: StrategyConversation; messages: StrategyMessage[] }>(
    `/api/agent/conversations/${id}`
  );

export const deleteStrategyConversation = (id: string) =>
  apiFetch<{ ok: boolean }>(`/api/agent/conversations/${id}`, {
    method: "DELETE",
  });

export const sendStrategyMessage = (conversationId: string, message: string) =>
  apiFetch<{ response: string; role: string; conversation_id: string }>(
    "/api/agent/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: conversationId, message }),
    }
  );

export const fetchUserProfile = () => apiFetch<UserProfile>("/api/profile");

export const updateUserProfile = (profile: Partial<UserProfile>) =>
  apiFetch<{ ok: boolean }>("/api/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });

export const completeOnboarding = (answers: Record<string, string>) =>
  apiFetch<{ plan: string; profile: Record<string, unknown> }>("/api/agent/onboarding-complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });

export async function uploadOpticImage(file: File): Promise<OpticUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch("/api/optic/upload", {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json();
}
