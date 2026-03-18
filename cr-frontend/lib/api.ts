import type {
  Campaign,
  AnalyticsItem,
  Account,
  PollResult,
  Submission,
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
