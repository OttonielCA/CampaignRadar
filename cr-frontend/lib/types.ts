export interface ResourceItem {
  label: string;
  url: string;
  platform: string;
}

export interface RequirementItem {
  text: string;
  platform: string;
  is_mandatory: boolean;
}

export interface Campaign {
  id: string;
  title: string | null;
  brand: string | null;
  category: string | null;
  sub_niche: string | null;
  social_platforms: string[] | null;
  price_per_1k_views: number | null;
  total_budget: number | null;
  budget_spent: number | null;
  progress_pct: number | null;
  description: string | null;
  resource_links: string[] | null;
  resources_json: ResourceItem[] | null;
  requirements: RequirementItem[] | null;
  thumbnail_url: string | null;
  internal_status: string;
  assigned_account_id: string | null;
  scraped_at: string;
  first_scraped_at: string;
}

export interface AnalyticsItem {
  category: string;
  campaign_count: number;
  total_budget: number;
}

export interface Account {
  id: string;
  niche_name: string;
  platform: string;
}

export interface ScrapeResult {
  scraped: number;
  new: number;
  updated: number;
  archived: number;
}

export interface PollResult {
  has_new: boolean;
  new_count: number;
}

export interface FilterState {
  search: string;
  categories: Set<string>;
  statuses: Set<string>;
  platforms: Set<string>;
  priceMin: number;
  priceMax: number;
  budgetMin: number;
  budgetMax: number;
  quickFilter: string;
}

export interface Submission {
  id: string;
  campaign_id: string;
  account_id: string | null;
  submitted_url: string;
  platform: string;
  views_count: number;
  payment_status: string;
  estimated_payout: number | null;
  actual_payout: number | null;
  notes: string | null;
  submitted_at: string;
  updated_at: string;
}

// ── Optic Types ──────────────────────────────────────────────────

export interface OpticConversation {
  id: string;
  clip_plan_id: string;
  campaign_id: string;
  status: "active" | "paused" | "completed";
  current_segment_index: number | null;
  agent_context: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface OpticAttachment {
  type: "image";
  url: string;
}

export interface OpticToolCall {
  id: string;
  function: {
    name: string;
    arguments: string;
  };
}

export interface OpticMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "system" | "tool_result";
  content: string;
  tool_calls: OpticToolCall[] | null;
  attachments: OpticAttachment[] | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface OpticSegment {
  segment_id: number;
  start_time?: number;
  end_time?: number;
  duration_seconds?: number;
  text: string;
  asset_type: "remotion" | "image";
  status: "pending" | "rendered" | "approved" | "error";
  preview_url?: string;
  error?: string;
  component?: string;
  props?: Record<string, unknown>;
  image_prompt?: string;
}

export interface OpticPlan {
  segments: OpticSegment[];
  total_duration: number;
  segment_count: number;
}

export interface OpticToolResult {
  tool: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface OpticChatResponse {
  messages: OpticMessage[];
  plan: OpticPlan | null;
  conversation: OpticConversation;
  tool_results: OpticToolResult[];
}

export interface OpticSessionResponse extends OpticChatResponse {
  resumed: boolean;
}

export interface OpticUploadResult {
  filename: string;
  file_path: string;
  static_path: string;
  url: string;
}

// ── Strategy Agent Types ────────────────────────────────────────

export interface AgentMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StrategyConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface StrategyMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface UserProfile {
  id?: string;
  content_hours_per_week: number | null;
  monthly_earnings_goal: number | null;
  preferred_platforms: string[];
  content_style: string | null;
  notes: string | null;
  display_name: string | null;
  experience_level: string | null;
  has_existing_accounts: boolean;
  existing_account_details: string | null;
  editing_tools: string[] | null;
  content_goal: string | null;
  content_interests: string[] | null;
  onboarding_complete: boolean;
  onboarding_answers_json: Record<string, string> | null;
}

// ── Budget Intelligence Types ──────────────────────────────────

export interface BudgetSnapshot {
  date: string;
  total_budget: number | null;
  budget_spent: number | null;
  progress_pct: number | null;
  price_per_1k_views: number | null;
}

export type SignalType = "refill" | "price_increase" | "exhaustion" | "consistent";

export interface Signal {
  campaign_id: string;
  campaign_title: string | null;
  thumbnail_url: string | null;
  category: string | null;
  snapshot_date: string;
  type: SignalType;
  // refill
  refill_amount?: number;
  previous_spent?: number;
  current_spent?: number;
  // price_increase
  previous_price?: number;
  current_price?: number;
  pct_change?: number;
  // exhaustion
  progress_pct?: number;
  // consistent
  total_snapshots?: number;
}
