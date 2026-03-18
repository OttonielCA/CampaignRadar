# CampaignRadar — Campaign Intelligence

A full-stack application that scrapes, filters, enriches, and displays "Clipping" campaigns from [ContentRewards.com](https://contentrewards.com). The system extracts campaign data from Next.js RSC payloads via HTTP (no browser automation), filters for clipping-type campaigns, uses an LLM to generate sub-niche tags, persists everything to Supabase, and serves it through a real-time terminal-themed dashboard.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Directory Structure](#directory-structure)
- [Tech Stack](#tech-stack)
- [Environment Variables](#environment-variables)
- [Database Schema](#database-schema)
- [Backend — Detailed Module Reference](#backend--detailed-module-reference)
  - [config.py](#backendconfigpy)
  - [database/__init__.py](#backenddatabase__init__py)
  - [database/crud.py](#backenddatabasecrudpy)
  - [scraper/fetch.py](#backendscraperfetchpy)
  - [router/filter.py](#backendrouterfilterpy)
  - [router/tagger.py](#backendroutertaggerpy)
  - [main.py](#backendmainpy)
  - [services/scrape_service.py](#backendservicesscrape_servicepy)
- [API Endpoints](#api-endpoints)
- [Frontend — Detailed Reference](#frontend--detailed-reference)
  - [Pages](#pages)
  - [Components](#components)
  - [State Management](#state-management)
  - [Styling & Theme](#styling--theme)
- [Scrape Pipeline — End-to-End Flow](#scrape-pipeline--end-to-end-flow)
- [Background Scrape Service](#background-scrape-service)
- [Data Source — How ContentRewards Works](#data-source--how-contentrewards-works)
- [Data Cleaning & Gotchas](#data-cleaning--gotchas)
- [Running the Application](#running-the-application)
- [Current Limitations & Known Constraints](#current-limitations--known-constraints)

---

## Architecture Overview

```
┌──────────────────┐     GET /discover      ┌──────────────────────────┐
│  ContentRewards  │ ◄──────────────────────►│  backend/scraper/fetch   │
│  (Next.js site)  │   RSC payload (HTML)    │  - extract initialData   │
└──────────────────┘                         │  - clean $$ / platforms  │
                                             │  - fetch per-campaign    │
                                             │    staticDetails         │
                                             └────────┬─────────────────┘
                                                      │ cleaned campaigns[]
                                                      ▼
                                             ┌──────────────────────────┐
                                             │  backend/router/filter   │
                                             │  - keep campaignType     │
                                             │    == "clipping" only    │
                                             │  - extract resource URLs │
                                             │    from descriptions     │
                                             └────────┬─────────────────┘
                                                      │ clipping campaigns[]
                                                      ▼
                                             ┌──────────────────────────┐
                                             │  backend/router/tagger   │
                                             │  - LLM call via          │
                                             │    OpenRouter (Grok)     │
                                             │  - generates 1-2 word    │
                                             │    sub_niche label       │
                                             │  - only for NEW campaigns│
                                             └────────┬─────────────────┘
                                                      │ tagged campaigns[]
                                                      ▼
                                             ┌──────────────────────────┐
                                             │  backend/database/crud   │
                                             │  - upsert to Supabase    │
                                             │    campaigns_clipping    │
                                             │  - preserves existing    │
                                             │    sub_niche on updates  │
                                             │  - archives removed      │
                                             │    campaigns             │
                                             └────────┬─────────────────┘
                                                      │
                      ┌───────────────────────────────┘
                      ▼
┌──────────────────────────┐    FastAPI routes     ┌──────────────────────────┐
│     Supabase (PostgreSQL)│ ◄────────────────────►│  backend/main.py         │
│  - campaigns_clipping    │                       │  (FastAPI + background   │
│  - accounts              │                       │   scrape loop)           │
│  - submissions           │                       └────────┬─────────────────┘
└──────────────────────────┘                                │ JSON responses
                                                            │ (proxied via Next.js)
                                                            ▼
                                                   ┌──────────────────────────┐
                                                   │  cr-frontend/            │
                                                   │  Next.js 14 (App Router) │
                                                   │  - Screener page         │
                                                   │  - Workspace page        │
                                                   │  - Submission tracking   │
                                                   │  Terminal-themed UI      │
                                                   └──────────────────────────┘
```

---

## Directory Structure

```
cr-farm-project/
├── backend/
│   ├── main.py                 # FastAPI app: all API routes + background scrape loop
│   ├── config.py               # Loads .env → DATABASE_URL, SUPABASE_SECRET_KEY, LLM_API_KEY, PORT
│   ├── database/
│   │   ├── __init__.py         # Exports get_client() → supabase.Client
│   │   └── crud.py             # All DB operations: upsert, update, accounts, submissions
│   ├── scraper/
│   │   ├── __init__.py
│   │   └── fetch.py            # HTTP scraper: fetch RSC payload, clean data, enrich resources
│   ├── router/
│   │   ├── __init__.py
│   │   ├── filter.py           # Deterministic filtering (clipping only) + URL regex extraction
│   │   └── tagger.py           # LLM-based sub-niche tagging via OpenRouter
│   └── services/
│       ├── __init__.py
│       └── scrape_service.py   # Standalone scrape CLI (--once mode for manual runs)
├── cr-frontend/
│   ├── app/
│   │   ├── layout.tsx          # Root layout: AppProvider, Sidebar, scan-line overlay
│   │   ├── page.tsx            # Redirect → /screener
│   │   ├── globals.css         # Terminal theme, animations, shimmer skeletons
│   │   ├── screener/page.tsx   # Screener: ticker, stats, filters, campaign grid
│   │   ├── workspace/page.tsx  # Workspace: campaign list + detail panel
│   │   └── api/[...path]/      # Next.js API proxy → FastAPI backend
│   ├── components/
│   │   ├── sidebar/Sidebar.tsx           # Collapsible/pinnable sidebar with sync status
│   │   ├── ticker/Ticker.tsx             # Scrolling marquee of top campaigns
│   │   ├── screener/
│   │   │   ├── MarketStats.tsx           # 4 stat pills (market, avg price, active, spent)
│   │   │   ├── CategoryCards.tsx         # Top 5 category cards
│   │   │   ├── FilterBar.tsx             # Search, checkboxes, range sliders
│   │   │   ├── QuickFilters.tsx          # Quick filter pills
│   │   │   ├── CampaignGrid.tsx          # Sortable campaign table
│   │   │   └── Skeletons.tsx             # Skeleton loading placeholders
│   │   ├── workspace/
│   │   │   ├── CampaignList.tsx          # Left panel: searchable campaign list
│   │   │   ├── CampaignDetail.tsx        # Right panel: full campaign details
│   │   │   ├── ManagementControls.tsx    # Status/account management + account creation
│   │   │   ├── SubmissionTracker.tsx     # Submission CRUD + summary stats
│   │   │   └── PayoutCalculator.tsx      # Payout estimation table
│   │   └── ui/Toast.tsx                  # Toast notification system
│   ├── context/AppContext.tsx   # Global state: campaigns, accounts, analytics, auto-refresh
│   ├── lib/
│   │   ├── api.ts              # API client functions
│   │   ├── types.ts            # TypeScript interfaces
│   │   └── utils.ts            # Formatting utilities
│   └── .env.local              # NEXT_PUBLIC_API_URL=http://localhost:8000
├── .env                        # Backend environment variables (not committed)
├── .gitignore
├── requirements.txt            # Python dependencies
├── package.json
└── package-lock.json
```

---

## Tech Stack

| Layer | Technology | Details |
|-------|-----------|---------|
| **Backend** | Python 3.11+ | FastAPI web framework |
| **Server** | Uvicorn | ASGI server with background scrape loop |
| **Database** | Supabase (PostgreSQL) | Hosted PostgreSQL with REST client |
| **LLM** | OpenRouter API | Uses `x-ai/grok-4.1-fast` model via OpenAI-compatible SDK |
| **HTTP Scraping** | requests | Direct HTTP GET, no browser automation |
| **Frontend** | Next.js 14 (App Router) | React with TypeScript |
| **Styling** | Tailwind CSS + shadcn/ui | Custom terminal color palette |
| **Fonts** | Inter + JetBrains Mono | Google Fonts via `next/font` |

---

## Environment Variables

The `.env` file at the project root must contain:

```env
DATABASE_URL=<supabase-project-url>        # e.g., https://xxxx.supabase.co
SUPABASE_SECRET_KEY=<supabase-service-key>  # Service role key (not anon key)
LLM_API_KEY=<openrouter-api-key>            # sk-or-v1-... format
PORT=8000                                    # Optional, defaults to 8000
```

These are loaded by `backend/config.py` using `python-dotenv`. The app will crash on startup if `DATABASE_URL`, `SUPABASE_SECRET_KEY`, or `LLM_API_KEY` are missing.

The frontend uses `cr-frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## Database Schema

Three tables in Supabase PostgreSQL:

### `campaigns_clipping`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PRIMARY KEY | ContentRewards campaign UUID |
| `title` | `text` | NOT NULL | Campaign display title |
| `brand` | `text` | | Brand/creator name |
| `category` | `text` | | Broad category (e.g., "Music", "Technology") — normalized to title case |
| `sub_niche` | `text` | | LLM-generated 1-2 word label (e.g., "Mobile Game", "Skincare") |
| `social_platforms` | `text[]` | | PostgreSQL array: `["tiktok", "youtube", "instagram", "x"]` |
| `price_per_1k_views` | `numeric(10,4)` | | Dollar amount per 1,000 views |
| `total_budget` | `numeric(12,2)` | | Total campaign budget in USD |
| `budget_spent` | `numeric(12,2)` | | Amount already spent |
| `progress_pct` | `integer` | | 0–100 budget progress percentage |
| `description` | `text` | | Full campaign brief (plain text, may contain embedded URLs) |
| `resource_links` | `text[]` | | Extracted Google Drive/Docs/YouTube URLs (merged from description + staticDetails) |
| `thumbnail_url` | `text` | | Raw CDN URL for campaign thumbnail |
| `internal_status` | `text` | DEFAULT `'new'`, CHECK IN (`'new'`, `'in_progress'`, `'completed'`, `'rejected'`) | User-managed workflow status |
| `assigned_account_id` | `uuid` | NULLABLE, FK → accounts.id | Which theme page account is assigned |
| `scraped_at` | `timestamptz` | DEFAULT `now()` | Last scrape timestamp |

### `accounts`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | Auto-generated |
| `niche_name` | `text` | NOT NULL | Theme page name (e.g., "TechFindsDaily") |
| `platform` | `text` | NOT NULL | Social platform: TikTok, YouTube, Instagram, X |

### `submissions`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `uuid` | PRIMARY KEY, DEFAULT `gen_random_uuid()` | Auto-generated |
| `campaign_id` | `uuid` | NOT NULL, FK → campaigns_clipping.id ON DELETE CASCADE | Parent campaign |
| `account_id` | `uuid` | FK → accounts.id ON DELETE SET NULL | Account used for submission |
| `submitted_url` | `text` | NOT NULL | URL of the submitted content |
| `platform` | `text` | NOT NULL | Platform: TikTok, YouTube, Instagram, X |
| `views_count` | `integer` | DEFAULT 0 | Current view count |
| `payment_status` | `text` | DEFAULT `'pending'`, CHECK IN (`'pending'`, `'approved'`, `'paid'`, `'rejected'`) | Payment workflow status |
| `estimated_payout` | `numeric(10,2)` | | Computed: `(views_count / 1000) * price_per_1k_views` |
| `actual_payout` | `numeric(10,2)` | | Actual amount paid |
| `notes` | `text` | | Free-form notes |
| `submitted_at` | `timestamptz` | DEFAULT `now()` | Submission timestamp |
| `updated_at` | `timestamptz` | DEFAULT `now()` | Last update timestamp |

---

## Backend — Detailed Module Reference

### `backend/config.py`

Loads environment variables from `.env` using `python-dotenv`. Exports four module-level constants:

- `DATABASE_URL: str` — Supabase project URL
- `SUPABASE_SECRET_KEY: str` — Supabase service role key
- `LLM_API_KEY: str` — OpenRouter API key
- `PORT: int` — Server port (default 8000)

All three secrets use `os.environ[]` (not `os.getenv()`) so the app crashes immediately if they're missing, rather than failing silently later.

### `backend/database/__init__.py`

Exports a single function:

- **`get_client() -> supabase.Client`** — Creates and returns a new Supabase client using `DATABASE_URL` and `SUPABASE_SECRET_KEY`. A new client is created per call (no singleton/connection pool).

### `backend/database/crud.py`

All database operations. Functions:

- **`get_existing_ids(client) -> set[str]`** — Fetches all `id` values from `campaigns_clipping`. Used to determine which campaigns are new vs. updates (so LLM tagging is only run on new ones).

- **`get_existing_sub_niches(client) -> dict[str, str | None]`** — Fetches `{campaign_id: sub_niche}` for all existing campaigns. Used during upsert to explicitly re-include each campaign's existing `sub_niche` value, preventing PostgreSQL batch-column normalization from overwriting it with NULL.

- **`get_existing_user_fields(client) -> dict[str, dict]`** — Fetches `{campaign_id: {internal_status, assigned_account_id}}` for all existing campaigns. Preserves user-managed fields during upsert.

- **`upsert_new_campaigns(client, campaigns, user_fields_lookup) -> int`** — Upserts newly discovered campaigns (not yet in DB). Always includes the `sub_niche` column (defaults to `"Unknown"` if missing).

- **`upsert_existing_campaigns(client, campaigns, sub_niche_lookup, user_fields_lookup) -> int`** — Upserts previously seen campaigns. Preserves existing `sub_niche` and user-managed fields.

- **`archive_removed_campaigns(client, live_ids) -> int`** — Marks campaigns no longer present in live data as archived by setting `internal_status = 'completed'`.

- **`update_campaign(client, campaign_id, fields) -> None`** — Partial update of a single campaign row. Used by the PATCH endpoint.

- **`get_accounts(client) -> list[dict]`** — Returns all rows from `accounts` table.

- **`create_account(client, niche_name, platform) -> dict`** — Inserts a new account row.

- **`create_submission(client, data) -> dict`** — Creates a submission row.

- **`get_submissions_for_campaign(client, campaign_id) -> list[dict]`** — Returns submissions for a campaign, ordered by `submitted_at DESC`.

- **`update_submission(client, id, fields) -> dict`** — Partial update of a submission.

- **`delete_submission(client, id) -> None`** — Deletes a submission.

### `backend/scraper/fetch.py`

The core scraping module. Contains all HTTP fetching, RSC payload extraction, data cleaning, and per-campaign resource enrichment.

**Functions:**

- **`fetch_campaign_ids() -> set[str]`** — Lightweight check: fetches `/discover`, returns only the set of IDs for clipping campaigns. Used by the poll endpoint. Completes in ~1-2 seconds.

- **`fetch_raw_campaigns() -> tuple[list[dict], dict]`** — Full fetch of `/discover`, extracts RSC payload, returns `featuredCampaigns` array + `mix_lookup` dict for resolving socialPlatforms references.

- **`clean_campaigns(raw, mix_lookup) -> list[dict]`** — Normalizes money fields (`$$` prefix), categories (title case), socialPlatforms (RSC reference resolution), and descriptions (`$undefined` → None).

- **`enrich_with_resources(campaigns) -> list[dict]`** — Fetches `/discover/{id}` for each campaign in parallel (5 workers, 100ms rate limiting) to extract `staticDetails.resources[]` URLs.

### `backend/router/filter.py`

- **`filter_clipping(campaigns) -> list[dict]`** — Keeps only `campaignType == "clipping"`.
- **`extract_resource_links(description) -> list[str]`** — Regex extraction of Google Drive, Google Docs, YouTube URLs from description text.

### `backend/router/tagger.py`

- **`tag_sub_niche(title, description, category) -> str`** — LLM call via OpenRouter (`x-ai/grok-4.1-fast`). Returns a 1-2 word sub-niche label. Falls back to `"Unknown"` on error.

### `backend/main.py`

FastAPI application with all API routes, the scrape pipeline, and a background scrape loop.

**Background Scrape Loop:**
On server startup, a daemon thread launches that:
1. Runs an initial full scrape
2. Every 60 seconds: polls for new/ended campaigns, archives ended ones immediately
3. If new campaigns detected → triggers a full scrape
4. Every 15 minutes: triggers a full scrape regardless (catches budget/progress updates)

**Key Functions:**
- `run_scrape_pipeline() -> dict` — The full scrape pipeline extracted as a reusable function. Called by both the `/api/scrape` endpoint and the background loop.
- `_scrape_loop()` — Background thread function implementing the poll/scrape cycle.

**Pydantic Models:**
- `CampaignUpdate` — Optional `internal_status` and `assigned_account_id` for PATCH.
- `AccountCreate` — Required `niche_name` and `platform`.
- `SubmissionCreate` — Required `campaign_id`, `submitted_url`, `platform` with validation.
- `SubmissionUpdate` — Optional `views_count`, `payment_status`, `actual_payout`, `notes` with validation.

### `backend/services/scrape_service.py`

Standalone CLI tool for manual scrape operations. Calls the backend's API via HTTP.

```bash
# Single scrape and exit
python -m backend.services.scrape_service --once

# Custom backend URL
python -m backend.services.scrape_service --once --backend-url http://host:8000
```

This is separate from the built-in background loop. Useful for dev/testing or triggering an immediate scrape without waiting for the next poll cycle.

---

## API Endpoints

### `POST /api/scrape`

Triggers the full scrape pipeline. Returns summary:
```json
{ "scraped": 142, "new": 5, "updated": 137, "archived": 2 }
```

### `POST /api/scrape/test`

Debug endpoint. Runs fetch + clean only (no filtering, no DB, no LLM). Returns count and first 3 raw campaigns.

### `GET /api/debug/raw-fields`

Debug endpoint. Shows all unique keys across raw campaign objects and first 3 samples.

### `GET /api/campaigns`

Returns all rows from `campaigns_clipping`, sorted by `price_per_1k_views` descending.

### `GET /api/analytics`

Returns top 5 categories by total aggregate budget:
```json
[
  { "category": "Entertainment", "campaign_count": 45, "total_budget": 125000.00 },
  ...
]
```

### `PATCH /api/campaigns/{campaign_id}`

Partial update. Used for status changes and account assignments:
```json
{ "internal_status": "in_progress", "assigned_account_id": "uuid-here" }
```

### `GET /api/poll`

Lightweight check for new or ended campaigns. Archives ended campaigns immediately:
```json
{ "has_new": false, "new_count": 0, "archived": 2 }
```

### `GET /api/accounts`

Returns all accounts.

### `POST /api/accounts`

Creates an account: `{ "niche_name": "TechFindsDaily", "platform": "TikTok" }`

### `POST /api/submissions`

Creates a submission. Automatically computes `estimated_payout` from the campaign's `price_per_1k_views`:
```json
{
  "campaign_id": "uuid",
  "submitted_url": "https://tiktok.com/...",
  "platform": "TikTok",
  "views_count": 5000,
  "notes": "optional"
}
```

### `GET /api/submissions/{campaign_id}`

Returns all submissions for a campaign, ordered by `submitted_at DESC`.

### `PATCH /api/submissions/{submission_id}`

Partial update: `views_count`, `payment_status`, `actual_payout`, `notes`.

### `DELETE /api/submissions/{submission_id}`

Deletes a submission.

---

## Frontend — Detailed Reference

The frontend is a Next.js 14 App Router application with a dark terminal/hacker aesthetic. It communicates with the FastAPI backend via a Next.js API route proxy (`/api/[...path]` → `http://localhost:8000`).

### Pages

**Screener (`/screener`)** — The main campaign discovery page:
- **Ticker** — Scrolling marquee showing top campaigns by price and recently discovered campaigns (with NEW badge)
- **MarketStats** — 4 stat pills: Total Market, Avg Price/1K, Active Campaigns, Total Spent
- **CategoryCards** — Top 5 categories by budget with animated fade-up cards
- **QuickFilters** — Pills: All, Highest Paying (top 20), New Today (24h), Nearly Full (80%+), Has Resources
- **FilterBar** — Collapsible panel with search (200ms debounce), category/status/platform checkboxes, price/budget range sliders, active filter count badge, CLEAR button
- **CampaignGrid** — Sortable table with columns: Thumbnail, Title/Brand, Category/Sub-Niche, Price/1K, Budget (progress bar), Platforms, Resources, Status (badge), Account, Action ("Manage" link to workspace)
- **Skeleton loading** — Shimmer placeholders shown while data loads

**Workspace (`/workspace`)** — Campaign management and submission tracking:
- **CampaignList** (left panel, 320px) — Searchable, filterable list sorted by status priority then price. Status tabs: All / Active / New / Done
- **CampaignDetail** (right panel) — When a campaign is selected:
  - Header with thumbnail, title, brand, category/sub-niche badges, platform badges, external link
  - Stats grid: Price/1K, Total Budget, Spent (with progress bar), Remaining
  - **ManagementControls** — Status dropdown, account assignment dropdown, save button, account creation form
  - Description + resource links (open in new tab)
  - **SubmissionTracker** — Add submission form, mini-table of submissions with inline status changes, summary bar (submitted count, earned, pending)
  - **PayoutCalculator** — Estimate payouts at different view levels (1K, 5K, 10K, 50K, 100K)
- Supports deep linking: `/workspace?id={uuid}` auto-selects the campaign

### Components

**Sidebar** — Collapsible (56px collapsed, 200px expanded) with hover expand and pin toggle (persisted to localStorage). Navigation links with active route highlighting. Sync status footer showing a green pulsing dot and last sync timestamp.

**Toast System** — Fixed position notifications (top-right). Types: success (green), error (red), info (blue). Auto-dismiss after 3 seconds.

### State Management

**AppContext** (`context/AppContext.tsx`) — Global React context providing:
- `campaigns`, `accounts`, `analytics` — Fetched on mount
- `lastScrapeTime` — Derived from the most recent `scraped_at` in campaign data
- `isLoading` — True during initial data fetch
- `refreshCampaigns()`, `refreshAnalytics()`, `refreshAccounts()` — Manual refresh functions
- **Auto-refresh** — Campaigns and analytics refresh every 60 seconds to stay in sync with backend-driven scrapes

### Styling & Theme

Terminal-themed dark UI with custom Tailwind color palette:

| Token | Value | Usage |
|-------|-------|-------|
| `terminal-bg` | `#0a0e17` | Page background |
| `terminal-surface` | `#111827` | Cards, panels |
| `terminal-surface2` | `#1a2332` | Inputs, badges, deeper surfaces |
| `terminal-border` | `#1e2d4a` | Borders |
| `terminal-accent` | `#00d4aa` | Primary teal accent |
| `terminal-accent-dim` | `#00a88a` | Dimmer teal |
| `terminal-amber` | `#f59e0b` | Category labels, warnings |
| `terminal-muted` | `#6b7a99` | Secondary text |

**Animations:**
- `fadeUp` — Cards slide up + fade in
- `pulseGlow` — Teal glow pulse
- `flashGreen` — Brief green flash on row update
- `shimmer` — Skeleton loading gradient animation
- `toastIn/toastOut` — Toast slide in/out
- `tickerScroll` — Infinite marquee scroll

**Scan-line overlay** — Fixed full-screen div with faint teal repeating gradient simulating CRT scan lines (`pointer-events: none`, `z-index: 9999`).

---

## Scrape Pipeline — End-to-End Flow

When a scrape is triggered (by the background loop or `POST /api/scrape`):

```
1. HTTP GET contentrewards.com/discover
   └─ Response: ~500KB HTML with embedded RSC payload

2. Regex: find self.__next_f.push([1,"..."]) containing "initialData"
   └─ Decode unicode escapes
   └─ Brace-count to extract initialData JSON
   └─ Parse → { featuredCampaigns: [...240], featuredMixCampaigns: [...18] }

3. Build mix_lookup: { campaignId → socialPlatforms[] } from featuredMixCampaigns

4. Clean each campaign:
   ├─ "$$16,800" → 16800.0 (totalBudget, budgetSpent, pricePerView)
   ├─ "entertainment" → "Entertainment" (category)
   ├─ "$5:props:children:..." → [] or mix_lookup[id] (socialPlatforms)
   └─ "$undefined" → null (description)

5. Filter: keep only campaignType == "clipping"
   └─ ~140-160 campaigns typically pass

6. Per-campaign resource enrichment (parallel, 5 workers):
   ├─ GET /discover/{id} for each campaign
   ├─ Extract staticDetails.resources[].url
   └─ 100ms sleep between requests

7. Merge resource URLs per campaign:
   ├─ Static resource URLs (from step 6)
   ├─ + Description-embedded URLs (regex: Google Drive/Docs/YouTube)
   └─ Deduplicated → campaign.resource_links[]

8. Fetch existing campaign IDs from DB

9. For NEW campaigns only (id not in DB):
   └─ LLM call: tag_sub_niche(title, description, category)
       ├─ Model: x-ai/grok-4.1-fast via OpenRouter
       ├─ Returns: "Mobile Game", "Skincare", "Crypto Tool", etc.
       └─ Fallback on error: "Unknown"

10. Upsert campaigns to Supabase in two batches:
    ├─ upsert_new_campaigns(): new rows with LLM-generated sub_niche
    └─ upsert_existing_campaigns(): preserves existing sub_niche + user fields

11. Archive removed campaigns (no longer live on ContentRewards)

12. Return { scraped, new, updated, archived } counts
```

---

## Background Scrape Service

Scraping is fully automated via a background thread that starts with the backend server. **There is no scrape button in the frontend** — scraping is a backend-only operation.

**Behavior on server start:**
1. Runs an **initial full scrape** immediately
2. Enters a **poll loop** (every 60 seconds):
   - Fetches live campaign IDs from ContentRewards
   - Compares against DB — detects new campaigns and ended campaigns
   - **Archives ended campaigns immediately** (no need to wait for full scrape)
   - If new campaigns detected → triggers a full scrape
   - If 15 minutes since last full scrape → triggers a full scrape (catches budget/progress updates)

**Frontend auto-refresh:**
The frontend refreshes campaign and analytics data every 60 seconds, keeping the UI in sync with backend-driven scrapes without any user action.

**Manual scrape (dev/testing):**
```bash
python -m backend.services.scrape_service --once
```
This hits `POST /api/scrape` on the running backend and exits.

---

## Data Source — How ContentRewards Works

ContentRewards.com is a **Next.js 14+ App Router** application. There is no traditional REST or GraphQL API.

- All campaign data is embedded as a **React Server Component (RSC) flight payload** inside inline `<script>` tags on the `/discover` page.
- A single `GET https://contentrewards.com/discover` (no auth) returns all 240+ active campaigns in one response.
- Campaign detail pages (`/discover/{id}`) are modal overlays. The RSC response for each includes `staticDetails` with a `resources[]` array containing explicit resource URLs.
- There is no pagination — all campaigns load in one request.

**Campaign object fields from ContentRewards** (23 fields):

`id`, `title`, `brand`, `isVerified`, `campaignType` (`"clipping"` or `"ugc"`), `category`, `avatar`, `thumbnail`, `bannerImageUrl`, `bannerPriority`, `totalBudget`, `budgetSpent`, `pricePerView`, `progressPercentage`, `fundedAt`, `creators`, `socialPlatforms`, `stats` (`{ successRate, viewCount, engagement }`), `description`, `companyId`, `experienceId`, `whopProductRoute`, `whopExperienceId`.

---

## Data Cleaning & Gotchas

These are critical implementation details for anyone modifying the scraper:

1. **Double-dollar prefix**: All monetary string values use `$$` (e.g., `"$$1.25"` not `"$1.25"`). Cleaned by `_parse_money()`.

2. **socialPlatforms RSC references**: ~8% of `featuredCampaigns` entries have a string reference like `"$5:props:children:props:initialData:featuredMixCampaigns:1:socialPlatforms"` instead of an array. Resolved via `mix_lookup` from `featuredMixCampaigns`.

3. **Category case inconsistency**: Some entries use lowercase (`"music"`), most use title case (`"Music"`). Normalized with `.strip().title()`.

4. **`$undefined` sentinel**: Some description fields contain the literal string `"$undefined"` (RSC artifact). Replaced with `None`.

5. **Description-embedded URLs**: There is no dedicated `resourceUrl` field in the CR data. Google Drive, Google Docs, and YouTube links are raw URLs within the `description` text.

6. **staticDetails.resources[]**: Per-campaign detail pages contain a `staticDetails` object with explicit `resources[].url` entries. These are fetched separately and merged with description-embedded URLs.

7. **Thumbnail URL patterns**: Two CDN patterns exist:
   - `https://cdn.contentrewards.com/supabase_assets/campaigns/{uuid}/thumbnail_url/{timestamp}.{ext}`
   - `https://cdn.contentrewards.com/{user_id}/{timestamp}.{ext}`
   - Always store the raw CDN URL, not the `/_next/image?url=...` proxy URL.

8. **No pagination**: All campaigns in one request. If CR adds pagination in the future, check for `?page=` or `?cursor=` parameters.

---

## Running the Application

### Prerequisites

- Python 3.11+
- Node.js 18+
- A Supabase project with the required tables created (see [Database Schema](#database-schema))

### Install Dependencies

```bash
cd cr-farm-project
pip install -r requirements.txt

cd cr-frontend
npm install
```

### Create Database Tables

Run this SQL in your Supabase SQL editor:

```sql
CREATE TABLE campaigns_clipping (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  brand text,
  category text,
  sub_niche text,
  social_platforms text[],
  price_per_1k_views numeric(10,4),
  total_budget numeric(12,2),
  budget_spent numeric(12,2),
  progress_pct integer,
  description text,
  resource_links text[],
  thumbnail_url text,
  internal_status text DEFAULT 'new' CHECK (internal_status IN ('new', 'in_progress', 'completed', 'rejected')),
  assigned_account_id uuid NULL,
  scraped_at timestamptz DEFAULT now()
);

CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  niche_name text NOT NULL,
  platform text NOT NULL
);

CREATE TABLE submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns_clipping(id) ON DELETE CASCADE,
  account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  submitted_url text NOT NULL,
  platform text NOT NULL,
  views_count integer DEFAULT 0,
  payment_status text DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'approved', 'paid', 'rejected')),
  estimated_payout numeric(10,2),
  actual_payout numeric(10,2),
  notes text,
  submitted_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### Configure Environment

Create `.env` in the project root:

```env
DATABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-service-role-key
LLM_API_KEY=sk-or-v1-your-openrouter-key
PORT=8000
```

Create `cr-frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### Start the Application

**Terminal 1 — Backend** (includes automatic scraping):
```bash
cd cr-farm-project
uvicorn backend.main:app --reload --port 8000
```
The backend starts, runs an initial scrape, then polls every 60 seconds for changes.

**Terminal 2 — Frontend:**
```bash
cd cr-farm-project/cr-frontend
npm run dev
```

Open `http://localhost:3000` in a browser. The dashboard auto-populates with campaign data.

---

## Current Limitations & Known Constraints

1. **No authentication** — The dashboard and all API endpoints are unprotected. Anyone with network access to the server can read/modify data.

2. **No websocket/SSE for scrape progress** — The scrape runs synchronously in a single HTTP request. Long scrapes (~2-3 minutes due to per-campaign fetching) may appear to hang.

3. **Supabase client per request** — `get_client()` creates a new Supabase client on every API call. There is no connection pooling or singleton pattern.

4. **Analytics aggregation in Python** — The `GET /api/analytics` endpoint fetches all rows and aggregates in Python rather than using SQL `GROUP BY`. This works fine at current scale (~150-250 campaigns) but would not scale to thousands.

5. **LLM tagging is sequential** — Sub-niche tagging for new campaigns is done one-at-a-time in a loop (not batched or parallelized), adding latency proportional to the number of new campaigns.

6. **No error retry logic** — Failed HTTP requests (to ContentRewards or OpenRouter) are not retried. A single failure during enrichment silently results in empty resource links for that campaign.

7. **Rate limiting is minimal** — Per-campaign detail fetching uses 5 parallel workers with 100ms sleep. There is no exponential backoff or circuit breaker if ContentRewards rate-limits requests.

8. **Background scrape thread** — The scrape loop runs in a Python daemon thread, not a dedicated task queue. If the thread crashes, it won't restart until the server is restarted.
