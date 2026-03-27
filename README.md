# CampaignRadar — Campaign Intelligence & B-Roll Engine

A full-stack AI-powered platform for content creators that scrapes, filters, and enriches clipping campaigns from [ContentRewards.com](https://contentrewards.com), provides strategic AI advice, and generates custom b-roll video assets. The system extracts campaign data from Next.js RSC payloads via HTTP (no browser automation), uses LLMs for sub-niche tagging and strategic analysis, tracks budget trends, and generates video compositions via Remotion — all served through a real-time terminal-themed dashboard.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Directory Structure](#directory-structure)
- [Tech Stack](#tech-stack)
- [Environment Variables](#environment-variables)
- [Database Schema](#database-schema)
- [Backend — Detailed Module Reference](#backend--detailed-module-reference)
- [API Endpoints](#api-endpoints)
- [Frontend — Detailed Reference](#frontend--detailed-reference)
- [Scrape Pipeline — End-to-End Flow](#scrape-pipeline--end-to-end-flow)
- [Background Scrape Service](#background-scrape-service)
- [Strategy Agent](#strategy-agent)
- [Optic B-Roll Engine](#optic-b-roll-engine)
- [Budget Intelligence](#budget-intelligence)
- [Remotion Compositions](#remotion-compositions)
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
                                             └────────┬─────────────────┘
                                                      │ clipping campaigns[]
                                                      ▼
                                             ┌──────────────────────────┐
                                             │  backend/router/tagger   │
                                             │  - LLM via OpenRouter    │
                                             │    (Grok 4.1 Fast)       │
                                             │  - sub_niche labels      │
                                             └────────┬─────────────────┘
                                                      │ tagged campaigns[]
                                                      ▼
                                             ┌──────────────────────────┐
                                             │  backend/database/crud   │
                                             │  - upsert to Supabase    │
                                             │  - preserves user fields │
                                             │  - archives removed      │
                                             └────────┬─────────────────┘
                                                      │
                      ┌───────────────────────────────┘
                      ▼
┌──────────────────────────┐    FastAPI routes     ┌──────────────────────────┐
│     Supabase (PostgreSQL)│ ◄────────────────────►│  backend/main.py         │
│  - campaigns_clipping    │                       │  (FastAPI + background   │
│  - accounts              │                       │   scrape loop)           │
│  - submissions           │                       └────────┬─────────────────┘
│  - budget_snapshots      │                                │
│  - clip_plans            │      ┌─────────────────────────┼────────────────────┐
│  - clip_plan_assets      │      │                         │                    │
│  - optic_conversations   │      ▼                         ▼                    ▼
│  - optic_messages        │  ┌────────────┐   ┌──────────────────┐   ┌──────────────────┐
│  - strategy_conversations│  │  Strategy   │   │  Optic B-Roll    │   │  Budget          │
│  - strategy_messages     │  │  Agent      │   │  Engine           │   │  Intelligence    │
│  - user_profile          │  │  (AI Chat)  │   │  (Video Gen)     │   │  (Trends)        │
└──────────────────────────┘  └────────────┘   └──────────────────┘   └──────────────────┘
                                                        │
                                              ┌─────────┼─────────┐
                                              ▼                   ▼
                                     ┌──────────────┐   ┌──────────────────┐
                                     │  Wavespeed   │   │  Remotion        │
                                     │  (Image Gen) │   │  (Video Render)  │
                                     └──────────────┘   └──────────────────┘
                                                                  │
                                                                  ▼
                                                   ┌──────────────────────────┐
                                                   │  cr-frontend/            │
                                                   │  Next.js (App Router)    │
                                                   │  - Screener page         │
                                                   │  - Workspace page        │
                                                   │  - Strategy Agent page   │
                                                   │  - Optic Studio page     │
                                                   │  Terminal-themed UI      │
                                                   └──────────────────────────┘
```

---

## Directory Structure

```
cr-farm-project/
├── backend/
│   ├── main.py                    # FastAPI app: all API routes + background scrape loop
│   ├── config.py                  # Loads .env → DATABASE_URL, SUPABASE_SECRET_KEY, LLM_API_KEY, etc.
│   ├── requirements.txt           # Python dependencies
│   ├── database/
│   │   ├── __init__.py            # Exports get_client() → supabase.Client
│   │   ├── crud.py                # Core DB operations: campaigns, accounts, submissions
│   │   ├── crud_strategy.py       # Strategy conversation/message CRUD
│   │   ├── crud_optic.py          # Optic conversation/message CRUD
│   │   └── migrations/
│   │       ├── 003_clip_plans.sql         # clip_plans + clip_plan_assets tables
│   │       └── 004_optic_conversations.sql # optic conversations/messages tables
│   ├── scraper/
│   │   ├── __init__.py
│   │   └── fetch.py               # HTTP scraper: RSC payload extraction + enrichment
│   ├── router/
│   │   ├── __init__.py
│   │   ├── filter.py              # Clipping filter + URL regex extraction
│   │   └── tagger.py              # LLM-based sub-niche tagging via OpenRouter
│   └── services/
│       ├── __init__.py
│       ├── scrape_service.py      # Standalone scrape CLI (--once mode)
│       ├── agent.py               # Strategy Agent: conversational AI advisor
│       ├── optic_agent.py         # Optic Agent: caption analysis + segment refinement
│       ├── optic.py               # Caption analysis + style presets
│       ├── image_gen.py           # Wavespeed image generation client
│       ├── budget_intelligence.py # Snapshot/trend/signal detection
│       └── remotion_render.py     # Remotion composition rendering
├── cr-frontend/
│   ├── app/
│   │   ├── layout.tsx             # Root layout: AppProvider, Sidebar, scan-line overlay
│   │   ├── page.tsx               # Redirect → /screener
│   │   ├── globals.css            # Terminal theme, animations, shimmer skeletons
│   │   ├── screener/page.tsx      # Campaign discovery dashboard
│   │   ├── workspace/page.tsx     # Campaign management dashboard (blank-first, pinned tabs)
│   │   ├── strategy/page.tsx      # Strategy Agent chat interface
│   │   ├── optic/page.tsx         # Optic B-Roll studio
│   │   └── api/[...path]/         # Next.js API proxy → FastAPI backend
│   ├── components/
│   │   ├── sidebar/Sidebar.tsx            # Collapsible/pinnable sidebar with sync status
│   │   ├── ticker/Ticker.tsx              # Scrolling marquee of top campaigns
│   │   ├── screener/
│   │   │   ├── MarketStats.tsx            # 4 stat pills
│   │   │   ├── CategoryCards.tsx          # Top 5 category cards
│   │   │   ├── FilterBar.tsx             # Search, checkboxes, range sliders
│   │   │   ├── QuickFilters.tsx          # Quick filter pills
│   │   │   ├── CampaignGrid.tsx          # Sortable campaign table
│   │   │   └── Skeletons.tsx             # Skeleton loading placeholders
│   │   ├── workspace/
│   │   │   ├── WorkspaceToolbar.tsx     # Sticky top bar: campaign picker + tabs
│   │   │   ├── CampaignPicker.tsx       # Search combobox to add campaigns
│   │   │   ├── WorkspaceTabs.tsx        # Horizontal tabs for pinned campaigns
│   │   │   ├── WorkspaceDashboard.tsx   # Full-width dashboard grid (empty + filled states)
│   │   │   ├── BudgetDonut.tsx          # Chart.js doughnut: spent vs remaining
│   │   │   ├── CampaignInfoPanel.tsx    # Description, resources, requirements panel
│   │   │   ├── ManagementControls.tsx   # Status/account management
│   │   │   ├── SubmissionTracker.tsx    # Submission CRUD + summary stats
│   │   │   ├── PayoutCalculator.tsx     # Payout estimation table
│   │   │   └── AgentContextCard.tsx     # Strategy advisor quick actions
│   │   ├── optic/
│   │   │   └── OpticStudio.tsx           # B-roll generation studio component
│   │   └── ui/Toast.tsx                  # Toast notification system
│   ├── context/AppContext.tsx     # Global state: campaigns, accounts, analytics, auto-refresh
│   ├── lib/
│   │   ├── api.ts                 # API client functions
│   │   ├── types.ts               # TypeScript interfaces
│   │   └── utils.ts               # Formatting utilities
│   └── .env.local                 # BACKEND_URL=http://localhost:8000
├── remotion-components/
│   ├── src/
│   │   ├── index.ts               # Entry point
│   │   ├── Root.tsx               # 6 default Remotion compositions
│   │   ├── compositions/          # KineticText, StatCounter, StepReveal, etc.
│   │   ├── schemas.ts             # Zod schemas for composition props
│   │   ├── types.ts               # TypeScript types
│   │   └── styles/                # Shared styles
│   ├── package.json
│   ├── remotion.config.ts         # VP9 codec config
│   └── out/                       # Rendered outputs
├── .env                           # Backend environment variables (not committed)
├── .gitignore
├── package.json                   # Root monorepo config
├── package-lock.json
└── README.md
```

---

## Tech Stack

| Layer | Technology | Details |
|-------|-----------|---------|
| **Backend** | Python 3.11+ | FastAPI web framework |
| **Server** | Uvicorn | ASGI server with background scrape loop |
| **Database** | Supabase (PostgreSQL) | Hosted PostgreSQL with REST client |
| **LLM** | OpenRouter API | Uses `x-ai/grok-4.1-fast` for tagging, strategy, and optic agents |
| **Image Generation** | Wavespeed API | Text-to-image (quick/standard/max quality tiers) |
| **Video Generation** | Remotion | Programmatic React video compositions (9:16 vertical) |
| **HTTP Scraping** | requests | Direct HTTP GET, no browser automation |
| **Frontend** | Next.js (App Router) | React with TypeScript |
| **Styling** | Tailwind CSS + shadcn/ui | Custom terminal color palette |
| **Fonts** | Inter + JetBrains Mono | Google Fonts via `next/font` |

---

## Environment Variables

### Backend `.env` (project root)

```env
DATABASE_URL=<supabase-project-url>           # e.g., https://xxxx.supabase.co
SUPABASE_SECRET_KEY=<supabase-service-key>     # Service role key (not anon key)
LLM_API_KEY=<openrouter-api-key>              # sk-or-v1-... format (strategy agent + tagger)
OPTIC_LLM_API_KEY=<openrouter-api-key>        # Optional, falls back to LLM_API_KEY
WAVESPEED_API_KEY=<wavespeed-api-key>         # Optional, for image generation
PORT=8000                                      # Optional, defaults to 8000
```

These are loaded by `backend/config.py` using `python-dotenv`. The app will crash on startup if `DATABASE_URL`, `SUPABASE_SECRET_KEY`, or `LLM_API_KEY` are missing.

### Frontend `cr-frontend/.env.local`

```env
BACKEND_URL=http://localhost:8000
```

---

## Database Schema

The application uses 10 tables in Supabase PostgreSQL:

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
| `resource_links` | `text[]` | | Extracted Google Drive/Docs/YouTube URLs |
| `thumbnail_url` | `text` | | Raw CDN URL for campaign thumbnail |
| `internal_status` | `text` | DEFAULT `'new'`, CHECK IN (`'new'`, `'in_progress'`, `'completed'`, `'rejected'`) | User-managed workflow status |
| `assigned_account_id` | `uuid` | NULLABLE, FK → accounts.id | Which theme page account is assigned |
| `scraped_at` | `timestamptz` | DEFAULT `now()` | Last scrape timestamp |
| `first_scraped_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Timestamp when campaign was first discovered |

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

### `budget_snapshots`

| Column | Type | Description |
|--------|------|-------------|
| `campaign_id` | `uuid` | FK → campaigns_clipping.id |
| `snapshot_date` | `date` | Date of the snapshot |
| `total_budget` | `numeric(12,2)` | Budget at time of snapshot |
| `budget_spent` | `numeric(12,2)` | Spent at time of snapshot |
| `progress_pct` | `integer` | Progress at time of snapshot |
| `price_per_1k_views` | `numeric(10,4)` | Price at time of snapshot |

### `clip_plans`

| Column | Type | Description |
|--------|------|-------------|
| `id` | `uuid` | PRIMARY KEY |
| `campaign_id` | `uuid` | FK → campaigns_clipping.id |
| `caption_text` | `text` | Original caption text |
| `niche_style` | `text` | Style preset name |
| `optic_plan_json` | `jsonb` | Full visual plan from LLM analysis |
| `status` | `text` | Plan status |
| `created_at` | `timestamptz` | Creation timestamp |
| `updated_at` | `timestamptz` | Last update timestamp |

### `clip_plan_assets`

| Column | Type | Description |
|--------|------|-------------|
| `id` | `uuid` | PRIMARY KEY |
| `clip_plan_id` | `uuid` | FK → clip_plans.id |
| `segment_id` | `text` | Segment identifier |
| `asset_type` | `text` | `"remotion"` or `"image"` |
| `component_code` | `text` | Remotion TSX code (for remotion assets) |
| `download_url` | `text` | URL to generated asset |
| `generation_status` | `text` | `"pending"`, `"generating"`, `"ready"`, `"failed"` |
| `error_message` | `text` | Error details if failed |

### `optic_conversations` / `optic_messages`

Optic Agent conversation sessions per clip plan, with full message history.

### `strategy_conversations` / `strategy_messages`

Strategy Agent chat conversations with persistent message history and auto-generated titles.

### `user_profile`

User configuration including earnings goals, platform preferences, and content style.

---

## Backend — Detailed Module Reference

### `backend/config.py`

Loads environment variables from `.env` using `python-dotenv`. Exports module-level constants:

- `DATABASE_URL: str` — Supabase project URL
- `SUPABASE_SECRET_KEY: str` — Supabase service role key
- `LLM_API_KEY: str` — OpenRouter API key
- `OPTIC_LLM_API_KEY: str` — Optional separate key for Optic Agent
- `WAVESPEED_API_KEY: str` — Optional Wavespeed image generation key
- `PORT: int` — Server port (default 8000)

### `backend/database/__init__.py`

- **`get_client() -> supabase.Client`** — Creates and returns a new Supabase client. A new client is created per call (no singleton/connection pool).

### `backend/database/crud.py`

Core campaign, account, and submission operations:

- **`get_existing_ids(client) -> set[str]`** — All campaign IDs from DB (for new vs. update detection)
- **`get_existing_sub_niches(client) -> dict[str, str | None]`** — Preserves existing sub_niche during upsert
- **`get_existing_user_fields(client) -> dict[str, dict]`** — Preserves internal_status and assigned_account_id
- **`upsert_new_campaigns(client, campaigns, user_fields_lookup) -> int`** — Insert newly discovered campaigns
- **`upsert_existing_campaigns(client, campaigns, sub_niche_lookup, user_fields_lookup) -> int`** — Update existing, preserving user fields
- **`archive_removed_campaigns(client, live_ids) -> int`** — Mark ended campaigns as completed
- **`update_campaign(client, campaign_id, fields) -> None`** — Partial update (PATCH)
- **`get_accounts / create_account`** — Account CRUD
- **`create_submission / get_submissions_for_campaign / update_submission / delete_submission`** — Submission CRUD

### `backend/database/crud_strategy.py`

Strategy Agent persistence:

- **`create_conversation / get_conversations / get_conversation / delete_conversation`**
- **`add_message / get_messages`** — Message history with role and content

### `backend/database/crud_optic.py`

Optic Agent persistence:

- **`create_optic_conversation / get_optic_conversations / get_optic_conversation`**
- **`add_optic_message`** — Message history with image support
- **`update_conversation_context`** — Persists agent context (JSONB)

### `backend/scraper/fetch.py`

Core scraping module:

- **`fetch_campaign_ids() -> set[str]`** — Lightweight poll: returns only IDs for clipping campaigns (~1-2s)
- **`fetch_raw_campaigns() -> tuple[list[dict], dict]`** — Full fetch, extracts RSC payload
- **`clean_campaigns(raw, mix_lookup) -> list[dict]`** — Normalizes money, categories, platforms, descriptions
- **`enrich_with_resources(campaigns) -> list[dict]`** — Parallel per-campaign detail fetch (5 workers, 100ms rate limiting)

### `backend/router/filter.py`

- **`filter_clipping(campaigns) -> list[dict]`** — Keeps only `campaignType == "clipping"`
- **`extract_resource_links(description) -> list[str]`** — Regex extraction of Google Drive/Docs/YouTube URLs

### `backend/router/tagger.py`

- **`tag_sub_niche(title, description, category) -> str`** — LLM call via OpenRouter. Returns 1-2 word sub-niche label. Falls back to `"Unknown"` on error.

### `backend/services/agent.py`

Strategy Agent — conversational AI advisor with tool use:

- **Tools available**: `market_overview`, `top_categories`, `niche_opportunity_score`, `budget_signals`, `earnings_strategy`
- Queries live campaign data from Supabase to answer strategic questions
- Uses OpenRouter (Grok 4.1 Fast) with full conversation context

### `backend/services/optic_agent.py`

Optic Agent — specialized AI for b-roll video generation:

- Analyzes captions and generates visual plans (JSON)
- Interactive chat for segment refinement
- Generates Remotion component code (custom React TSX)
- Triggers image generation via Wavespeed
- Supports multimodal input (image uploads)

### `backend/services/optic.py`

Caption analysis and style presets:

- **Style presets**: `business_clean`, `finance_trust`, `education_clear`, `tech_dark`, `gaming_neon`, `beauty_soft`
- Caption parsing: extracts segments, identifies required visual types

### `backend/services/image_gen.py`

Wavespeed image generation client:

- **Tiers**: `quick` (fastest), `standard` (balanced), `max` (highest quality)
- Async polling for generation status
- Returns download URL on completion

### `backend/services/budget_intelligence.py`

Budget trend analysis:

- Takes daily snapshots of all campaign budgets
- Detects signals: price increases, budget refills, budget exhaustion
- Provides 14-30 day sparkline data for trend visualization

### `backend/services/remotion_render.py`

Remotion composition rendering:

- Renders custom React components to WebM video (VP9 codec)
- 9:16 vertical format (1080x1920, 30fps)
- Serves rendered files via static endpoint

### `backend/main.py`

FastAPI application with all API routes, the scrape pipeline, and a background scrape loop.

**Background Scrape Loop:**
1. Runs an initial full scrape on startup
2. Every 60 seconds: polls for new/ended campaigns, archives ended ones immediately
3. If new campaigns detected → triggers a full scrape
4. Every 15 minutes: triggers a full scrape regardless (catches budget/progress updates)

---

## API Endpoints

### Campaign Scraping & Discovery

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/scrape` | Trigger full scrape pipeline → `{ scraped, new, updated, archived }` |
| `POST` | `/api/scrape/test` | Debug: fetch+clean only (no DB, no LLM) |
| `GET` | `/api/campaigns` | All campaigns, sorted by price desc |
| `GET` | `/api/analytics` | Top 5 categories by total budget |
| `PATCH` | `/api/campaigns/{id}` | Update status/account assignment |
| `GET` | `/api/poll` | Lightweight new/ended check + auto-archive |
| `GET` | `/api/debug/raw-fields` | Raw campaign schema debug |

### Budget Intelligence

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/signals` | Market signal detection (price changes, refills, exhaustion) |
| `GET` | `/api/snapshots` | 14-day sparklines for all campaigns |
| `GET` | `/api/snapshots/{campaign_id}` | 30-day trend for one campaign |

### Accounts & Submissions

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/accounts` | List all accounts |
| `POST` | `/api/accounts` | Create account: `{ niche_name, platform }` |
| `POST` | `/api/submissions` | Create submission (auto-computes estimated_payout) |
| `GET` | `/api/submissions/{campaign_id}` | Submissions for a campaign |
| `PATCH` | `/api/submissions/{id}` | Update views/payment status |
| `DELETE` | `/api/submissions/{id}` | Delete submission |

### Strategy Agent

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/agent/conversations` | List conversations |
| `POST` | `/api/agent/conversations` | Create conversation |
| `GET` | `/api/agent/conversations/{id}` | Load conversation with messages |
| `DELETE` | `/api/agent/conversations/{id}` | Delete conversation |
| `POST` | `/api/agent/chat` | Send message, get AI response |
| `GET` | `/api/profile` | Get user profile |
| `PUT` | `/api/profile` | Update user profile |

### Optic B-Roll Engine

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/optic/start` | Create clip plan + agent session from captions |
| `POST` | `/api/optic/chat` | Agent chat with optional image upload |
| `GET` | `/api/optic/conversations/{campaign_id}` | Conversations for a campaign |
| `GET` | `/api/optic/conversation/{id}` | Load full conversation session |
| `GET` | `/api/optic/render-status/{asset_id}` | Asset generation status |
| `POST` | `/api/optic/export/{clip_plan_id}` | Export approved segments at full quality |
| `POST` | `/api/optic/upload` | Upload image asset (10MB limit) |

### Clip Plans

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/clip-plans` | Create clip plan |
| `GET` | `/api/clip-plans/{campaign_id}` | Plans for a campaign |
| `PATCH` | `/api/clip-plans/{id}` | Update plan status/JSON |

### Image & Video Generation

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/generate/analyze` | Analyze captions, return visual plan |
| `GET` | `/api/generate/styles` | Available style presets |
| `POST` | `/api/generate/image` | Generate b-roll image via Wavespeed |
| `GET` | `/api/generate/image/tiers` | Available quality tiers |
| `GET` | `/api/renders/*` | Static serve rendered videos |
| `GET` | `/api/uploads/*` | Static serve uploaded images |

---

## Frontend — Detailed Reference

The frontend is a Next.js App Router application with a dark terminal/hacker aesthetic. It communicates with the FastAPI backend via a Next.js API route proxy (`/api/[...path]` → backend).

### Pages

**Screener (`/screener`)** — Campaign discovery dashboard:
- **Ticker** — Scrolling marquee showing top campaigns by price and recently discovered campaigns (NEW badge)
- **MarketStats** — 4 stat pills: Total Market, Avg Price/1K, Active Campaigns, Total Spent
- **CategoryCards** — Top 5 categories by budget with animated fade-up cards
- **QuickFilters** — Pills: All, Highest Paying (top 20), New Today (24h), Nearly Full (80%+), Has Resources
- **FilterBar** — Collapsible panel with search (200ms debounce), category/status/platform checkboxes, price/budget range sliders, active filter count badge, CLEAR button
- **CampaignGrid** — Sortable table with columns: Thumbnail, Title/Brand, Category/Sub-Niche, Price/1K, Budget (progress bar), Platforms, Resources, Status (badge), Account, Action
- **Skeleton loading** — Shimmer placeholders shown while data loads

**Workspace (`/workspace`)** — Campaign management dashboard:
- **Blank-first design** — Dashboard starts empty with placeholder charts and dashed stat cards until a campaign is added
- **CampaignPicker** — Search combobox to find and add campaigns to the workspace (filters by title, brand, category)
- **WorkspaceTabs** — Horizontal tab strip for pinned campaigns with close buttons; switch between campaigns to update dashboard data
- **WorkspaceDashboard** — Full-width grid layout with stats row (price, budget, spent, remaining), budget trend chart (Chart.js line), budget donut (Chart.js doughnut), strategy advisor, management controls, campaign info, submissions, and payout calculator
- **BudgetDonut** — Doughnut chart showing spent vs remaining with percentage center overlay
- **Pinned campaigns** — Persisted in localStorage, survive page refreshes
- **ManagementControls** — Status dropdown, account assignment, save button, account creation form
- **SubmissionTracker** — Add submission form, mini-table with inline status changes, summary bar
- **PayoutCalculator** — Estimate payouts at different view levels (1K, 5K, 10K, 50K, 100K)
- Deep linking: `/workspace?id={uuid}` auto-pins and selects the campaign

**Strategy (`/strategy`)** — AI advisor chat:
- Conversational interface with the Strategy Agent
- Quick action buttons for common queries
- Conversation history sidebar
- Full message persistence

**Optic (`/optic`)** — B-Roll generation studio:
- Upload captions → LLM analyzes → returns visual plan
- Interactive chat to refine individual segments
- Asset generation (Remotion code + Wavespeed images)
- Preview and export at full quality
- Style preset selection

### Components

**Sidebar** — Collapsible (56px collapsed, 200px expanded) with hover expand and pin toggle (persisted to localStorage). Navigation links with active route highlighting. Sync status footer showing a green pulsing dot and last sync timestamp.

**OpticStudio** — Full-featured b-roll creation workspace with caption input, segment visualization, asset preview, and export controls.

**Toast System** — Fixed position notifications (top-right). Types: success (green), error (red), info (blue). Auto-dismiss after 3 seconds.

### State Management

**AppContext** (`context/AppContext.tsx`) — Global React context providing:
- `campaigns`, `accounts`, `analytics` — Fetched on mount
- `lastScrapeTime` — Derived from the most recent `scraped_at` in campaign data
- `isLoading` — True during initial data fetch
- `refreshCampaigns()`, `refreshAnalytics()`, `refreshAccounts()` — Manual refresh functions
- **Auto-refresh** — Campaigns and analytics refresh every 60 seconds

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

**Animations:** `fadeUp`, `pulseGlow`, `flashGreen`, `shimmer`, `toastIn/toastOut`, `tickerScroll`

**Scan-line overlay** — Fixed full-screen CRT scan line effect (`pointer-events: none`, `z-index: 9999`).

---

## Scrape Pipeline — End-to-End Flow

When a scrape is triggered (by the background loop or `POST /api/scrape`):

```
1. HTTP GET contentrewards.com/discover
   └─ Response: ~500KB HTML with embedded RSC payload

2. Regex: find self.__next_f.push([1,"..."]) containing "initialData"
   └─ Decode unicode escapes → brace-count extract → parse JSON
   └─ { featuredCampaigns: [...240], featuredMixCampaigns: [...18] }

3. Build mix_lookup: { campaignId → socialPlatforms[] } from featuredMixCampaigns

4. Clean each campaign:
   ├─ "$$16,800" → 16800.0 (totalBudget, budgetSpent, pricePerView)
   ├─ "entertainment" → "Entertainment" (category)
   ├─ RSC references → resolved via mix_lookup (socialPlatforms)
   └─ "$undefined" → null (description)

5. Filter: keep only campaignType == "clipping" (~140-160 campaigns)

6. Per-campaign resource enrichment (parallel, 5 workers):
   ├─ GET /discover/{id} for each campaign
   ├─ Extract staticDetails.resources[].url
   └─ 100ms sleep between requests

7. Merge resource URLs: static + description-embedded (regex) → deduplicated

8. Fetch existing campaign IDs from DB

9. For NEW campaigns only: LLM call → sub_niche label (fallback: "Unknown")

10. Upsert to Supabase in two batches:
    ├─ upsert_new_campaigns(): with LLM-generated sub_niche
    └─ upsert_existing_campaigns(): preserves existing sub_niche + user fields

11. Archive removed campaigns

12. Return { scraped, new, updated, archived } counts
```

---

## Background Scrape Service

Scraping is fully automated via a background thread that starts with the backend server. **There is no scrape button in the frontend.**

**Behavior on server start:**
1. Runs an **initial full scrape** immediately
2. Enters a **poll loop** (every 60 seconds):
   - Fetches live campaign IDs from ContentRewards
   - Compares against DB — detects new and ended campaigns
   - **Archives ended campaigns immediately**
   - If new campaigns detected → triggers a full scrape
   - If 15 minutes since last full scrape → triggers a full scrape (catches budget/progress updates)

**Frontend auto-refresh:** Campaigns and analytics refresh every 60 seconds.

**Manual scrape (dev/testing):**
```bash
python -m backend.services.scrape_service --once
```

---

## Strategy Agent

The Strategy Agent is a conversational AI advisor that provides real-time market intelligence by querying live campaign data from Supabase.

**Available tools:**
- `market_overview` — Overall market statistics and trends
- `top_categories` — Best categories by budget, campaign count, and pricing
- `niche_opportunity_score` — Scores a specific niche based on competition and budget
- `budget_signals` — Detects price changes, refills, and exhaustion patterns
- `earnings_strategy` — Personalized earning recommendations based on user profile

**Quick actions:** Pre-built prompts for common questions like "What niches are most profitable?" or "Which campaigns should I prioritize?"

Conversations are persisted in Supabase with full message history. First user message auto-generates a conversation title.

---

## Optic B-Roll Engine

The Optic Engine generates custom b-roll video assets for content creators using AI-powered caption analysis and programmatic video generation.

**Workflow:**
1. **Start session** — Upload caption text → LLM analyzes → returns visual plan (JSON segments)
2. **Style selection** — Choose from presets: `business_clean`, `finance_trust`, `education_clear`, `tech_dark`, `gaming_neon`, `beauty_soft`
3. **Refine segments** — Interactive chat with the Optic Agent to adjust individual segments
4. **Generate assets** — Two types:
   - **Remotion compositions** — Custom React TSX components rendered to WebM video (1080x1920, 30fps)
   - **Wavespeed images** — AI-generated images at quick/standard/max quality tiers
5. **Export** — Re-render approved segments at full quality

**Supports:**
- Multimodal input (image uploads for reference)
- Per-segment approval workflow
- Persistent conversation context
- 10MB upload limit for images

---

## Budget Intelligence

Daily tracking and trend analysis for campaign budgets.

**Features:**
- **Daily snapshots** — Records total_budget, budget_spent, progress_pct, price_per_1k_views for all campaigns
- **Trend detection** — Identifies price increases, budget refills, and budget exhaustion
- **Sparkline data** — 14-day history for dashboard visualization
- **Signal detection** — Compares two most recent snapshot dates to surface notable changes

---

## Remotion Compositions

Six preset compositions, all in 9:16 vertical format (1080x1920, 30fps):

| Composition | Description |
|-------------|-------------|
| **KineticText** | Animated text reveal with subtitle |
| **StatCounter** | Number animation with label (finance/revenue style) |
| **StepReveal** | Numbered/bullet-point list animation |
| **DataChart** | Bar/line chart visualization |
| **AbstractBg** | Particle/gradient animated backgrounds |
| **BrandEndCard** | Outro card with headline + CTA |

Compositions use Zod schemas for prop validation. The Optic Agent generates custom component code beyond these presets.

---

## Data Source — How ContentRewards Works

ContentRewards.com is a **Next.js App Router** application. There is no traditional REST or GraphQL API.

- All campaign data is embedded as a **React Server Component (RSC) flight payload** inside inline `<script>` tags on `/discover`.
- A single `GET https://contentrewards.com/discover` (no auth) returns all 240+ active campaigns.
- Campaign detail pages (`/discover/{id}`) are modal overlays with `staticDetails.resources[]`.
- There is no pagination — all campaigns in one request.

**Campaign fields from ContentRewards** (23 fields):
`id`, `title`, `brand`, `isVerified`, `campaignType`, `category`, `avatar`, `thumbnail`, `bannerImageUrl`, `bannerPriority`, `totalBudget`, `budgetSpent`, `pricePerView`, `progressPercentage`, `fundedAt`, `creators`, `socialPlatforms`, `stats`, `description`, `companyId`, `experienceId`, `whopProductRoute`, `whopExperienceId`.

---

## Data Cleaning & Gotchas

1. **Double-dollar prefix**: Monetary strings use `$$` (e.g., `"$$1.25"`). Cleaned by `_parse_money()`.
2. **socialPlatforms RSC references**: ~8% have string references instead of arrays. Resolved via `mix_lookup`.
3. **Category case inconsistency**: Normalized with `.strip().title()`.
4. **`$undefined` sentinel**: RSC artifact replaced with `None`.
5. **Description-embedded URLs**: Google Drive/Docs/YouTube links extracted via regex.
6. **staticDetails.resources[]**: Fetched separately per campaign and merged with description URLs.
7. **Thumbnail URL patterns**: Two CDN patterns exist — always store raw CDN URL.
8. **No pagination**: All campaigns in one request.

---

## Running the Application

### Prerequisites

- Python 3.11+
- Node.js 18+
- A Supabase project with the required tables created (see [Database Schema](#database-schema))

### Install Dependencies

```bash
cd cr-farm-project
pip install -r backend/requirements.txt

cd cr-frontend
npm install

cd ../remotion-components
npm install
```

### Create Database Tables

Run the SQL from the [Database Schema](#database-schema) section in your Supabase SQL editor. Additional migration scripts are in `backend/database/migrations/`:

- `003_clip_plans.sql` — clip_plans + clip_plan_assets tables
- `004_optic_conversations.sql` — optic conversations/messages tables

### Configure Environment

Create `.env` in the project root:
```env
DATABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-service-role-key
LLM_API_KEY=sk-or-v1-your-openrouter-key
WAVESPEED_API_KEY=your-wavespeed-key
PORT=8000
```

Create `cr-frontend/.env.local`:
```env
BACKEND_URL=http://localhost:8000
```

### Start the Application

**Terminal 1 — Backend** (includes automatic scraping):
```bash
cd cr-farm-project
uvicorn backend.main:app --reload --port 8000
```
The backend starts, runs an initial scrape, then polls every 60 seconds.

**Terminal 2 — Frontend:**
```bash
cd cr-farm-project/cr-frontend
npm run dev
```

**Terminal 3 — Remotion Studio** (optional, for composition development):
```bash
cd cr-farm-project/remotion-components
npx remotion studio
```

Open `http://localhost:3000` in a browser. The dashboard auto-populates with campaign data.

---

## Current Limitations & Known Constraints

1. **No authentication** — The dashboard and all API endpoints are unprotected.
2. **No websocket/SSE for scrape progress** — Long scrapes (~2-3 minutes) may appear to hang.
3. **Supabase client per request** — No connection pooling or singleton pattern.
4. **Analytics aggregation in Python** — Works at current scale (~150-250 campaigns) but wouldn't scale to thousands.
5. **LLM tagging is sequential** — Sub-niche tagging done one-at-a-time, adding latency proportional to new campaign count.
6. **No error retry logic** — Failed HTTP requests are not retried.
7. **Rate limiting is minimal** — No exponential backoff or circuit breaker.
8. **Background scrape thread** — Runs as a daemon thread, won't restart if crashed.
9. **Remotion rendering is local** — Video generation requires Node.js on the backend server; no cloud rendering.
10. **Wavespeed dependency** — Image generation requires a valid Wavespeed API key; no fallback provider.
