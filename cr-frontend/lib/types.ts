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
  thumbnail_url: string | null;
  internal_status: string;
  assigned_account_id: string | null;
  scraped_at: string;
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
