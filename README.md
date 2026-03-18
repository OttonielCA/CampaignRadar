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
- [API Endpoints](#api-endpoints)
- [Frontend — Detailed Reference](#frontend--detailed-reference)
  - [index.html](#frontendindexhtml)
  - [app.ts / app.js](#frontendappts--appjs)
  - [styles.css](#frontendstylescss)
- [Scrape Pipeline — End-to-End Flow](#scrape-pipeline--end-to-end-flow)
- [Data Source — How ContentRewards Works](#data-source--how-contentrewards-works)
- [Data Cleaning & Gotchas](#data-cleaning--gotchas)
- [Running the Application](#running-the-application)
- [TypeScript Compilation](#typescript-compilation)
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
                                             └────────┬─────────────────┘
                                                      │
                      ┌───────────────────────────────┘
                      ▼
┌──────────────────────────┐    FastAPI routes     ┌──────────────────────────┐
│     Supabase (PostgreSQL)│ ◄────────────────────►│  backend/main.py         │
│  - campaigns_clipping    │                       │  (FastAPI app)           │
│  - accounts              │                       │  serves API + static     │
└──────────────────────────┘                       └────────┬─────────────────┘
                                                            │ JSON responses
                                                            ▼
                                                   ┌──────────────────────────┐
                                                   │  frontend/               │
                                                   │  - index.html            │
                                                   │  - app.js (vanilla TS)   │
                                                   │  - styles.css            │
                                                   │  Terminal-themed UI      │
                                                   └──────────────────────────┘
```

---

## Directory Structure

```
cr-farm-project/
├── backend/
│   ├── __pycache__/
│   ├── main.py                 # FastAPI app: all API routes + static file mount
│   ├── config.py               # Loads .env → DATABASE_URL, SUPABASE_SECRET_KEY, LLM_API_KEY, PORT
│   ├── database/
│   │   ├── __init__.py         # Exports get_client() → supabase.Client
│   │   └── crud.py             # All DB operations: upsert, update, get accounts, etc.
│   ├── scraper/
│   │   ├── __init__.py         # Empty
│   │   └── fetch.py            # HTTP scraper: fetch RSC payload, clean data, enrich resources
│   └── router/
│       ├── __init__.py         # Empty
│       ├── filter.py           # Deterministic filtering (clipping only) + URL regex extraction
│       └── tagger.py           # LLM-based sub-niche tagging via OpenRouter
├── frontend/
│   ├── index.html              # Single-page dashboard (Tailwind CDN)
│   ├── app.ts                  # TypeScript source (canonical)
│   ├── app.js                  # Compiled JS (served to browser)
│   ├── styles.css              # Custom animations, scrollbar, scan-line overlay
│   └── tsconfig.json           # TypeScript config
├── .env                        # Environment variables (not committed)
├── .gitignore
├── requirements.txt            # Python dependencies
├── package.json                # Node devDependency (typescript)
└── package-lock.json
```

---

## Tech Stack

| Layer | Technology | Details |
|-------|-----------|---------|
| **Backend** | Python 3.11+ | FastAPI web framework |
| **Server** | Uvicorn | ASGI server |
| **Database** | Supabase (PostgreSQL) | Hosted PostgreSQL with REST client |
| **LLM** | OpenRouter API | Uses `x-ai/grok-4.1-fast` model via OpenAI-compatible SDK |
| **HTTP Scraping** | requests | Direct HTTP GET, no browser automation |
| **Frontend** | Vanilla TypeScript + HTML + CSS | No frameworks. TypeScript compiled to JS. |
| **Styling** | Tailwind CSS (CDN) | Loaded via `<script src="https://cdn.tailwindcss.com">` with custom theme |
| **Fonts** | Inter + JetBrains Mono | Google Fonts CDN |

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

---

## Database Schema

Two tables in Supabase PostgreSQL:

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
| `platform` | `text` | NOT NULL | Social platform: YouTube, TikTok, Instagram, Twitter, Facebook |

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

- **`upsert_new_campaigns(client, campaigns: list[dict]) -> int`** — Upserts newly discovered campaigns (not yet in DB). Always includes the `sub_niche` column (defaults to `"Unknown"` if missing). This ensures new rows always get a sub-niche value.

- **`upsert_existing_campaigns(client, campaigns: list[dict], sub_niche_lookup?) -> int`** — Upserts previously seen campaigns. Accepts an optional `sub_niche_lookup` dict (from `get_existing_sub_niches`); if omitted, fetches it internally. Each row's `sub_niche` is explicitly set to its current DB value (falling back to `"Unknown"`), so batch upserts never null out existing LLM-generated tags.

  Both functions share column mapping via the internal `_build_base_row()` helper:
  ```
  id              ← id
  title           ← title
  brand           ← brand
  category        ← category
  social_platforms ← socialPlatforms
  price_per_1k_views ← pricePerView
  total_budget    ← totalBudget
  budget_spent    ← budgetSpent
  progress_pct    ← progressPercentage
  description     ← description
  resource_links  ← resource_links (already merged by main.py)
  thumbnail_url   ← thumbnail
  scraped_at      ← generated at upsert time (UTC ISO 8601)
  ```
  Only `upsert_new_campaigns` adds: `sub_niche ← sub_niche (or "Unknown")`
  `upsert_existing_campaigns` adds: `sub_niche ← sub_niche_lookup[id] (or "Unknown")`

  **Why two functions?** PostgreSQL's upsert normalizes all rows in a batch to the same column set. Both functions now explicitly include `sub_niche` in every row to prevent batch-column normalization from nulling out existing values. The difference is the source: new campaigns get LLM-generated tags; existing campaigns get their current DB value preserved.

- **`update_campaign(client, campaign_id: str, fields: dict) -> None`** — Partial update of a single campaign row. Used by the PATCH endpoint for status/account changes from the frontend.

- **`get_accounts(client) -> list[dict]`** — Returns all rows from `accounts` table.

- **`create_account(client, niche_name: str, platform: str) -> dict`** — Inserts a new account row and returns the created record (including generated `id`).

### `backend/scraper/fetch.py`

The core scraping module. Contains all HTTP fetching, RSC payload extraction, data cleaning, and per-campaign resource enrichment.

**Constants:**
- `DISCOVER_URL = "https://contentrewards.com/discover"` — The single page containing all campaign data.
- `HEADERS` — Browser-like User-Agent, Accept, and Accept-Language headers.

**Functions:**

- **`fetch_campaign_ids() -> set[str]`**

  Makes a single `GET /discover` request (via `fetch_raw_campaigns()`), then returns only the set of IDs for campaigns where `campaignType == "clipping"`. Used exclusively by the `GET /api/poll` endpoint for a cheap existence check — no per-campaign requests, no DB writes, completes in ~1-2 seconds.

- **`fetch_raw_campaigns() -> tuple[list[dict], dict]`**

  1. Sends `GET` to `https://contentrewards.com/discover` with browser-like headers.
  2. Uses regex to find all `self.__next_f.push([1,"..."])` script blocks in the HTML.
  3. Finds the block containing `"initialData"`.
  4. Decodes unicode escapes (`\uXXXX` sequences).
  5. Uses brace-depth counting to extract the `initialData` JSON object.
  6. Parses JSON and returns:
     - `featuredCampaigns` array (all 240+ campaigns)
     - `mix_lookup` dict: `{campaign_id: socialPlatforms[]}` built from `featuredMixCampaigns` (used to resolve RSC reference strings in socialPlatforms).

- **`clean_campaigns(raw: list[dict], mix_lookup: dict) -> list[dict]`**

  Applies all data normalization:
  1. **Money fields** (`totalBudget`, `budgetSpent`, `pricePerView`): Strips `$$` prefix, commas, casts to float via `_parse_money()`.
  2. **Category**: Normalizes to title case (`.strip().title()`).
  3. **socialPlatforms**: If it's a list, keeps as-is. If it's a string (RSC reference artifact), looks up the real array from `mix_lookup` by campaign ID. Falls back to `[]`.
  4. **Description**: Replaces `"$undefined"` RSC sentinel with `None`.

- **`_get_static_details(campaign_id: str, session: requests.Session) -> dict`**

  Fetches the individual campaign page (`/discover/{id}`) to extract the `staticDetails` block. This block contains a `resources[]` array with explicit resource URLs that aren't in the main feed. Parses the double-JSON-encoded RSC payload by finding `\"staticDetails\":`, brace-counting, unescaping one level of JSON string encoding, and parsing.

- **`enrich_with_resources(campaigns: list[dict]) -> list[dict]`**

  Fetches `/discover/{id}` for each campaign **in parallel** using `ThreadPoolExecutor(max_workers=5)`. Adds `_static_resource_urls` key to each campaign dict. Includes a 100ms sleep per request for rate limiting. Preserves original campaign order in output.

- **`_parse_money(value) -> float`** — Strips `$$`, `$`, commas from money strings. Handles int/float passthrough.

- **`_normalize_url(url: str) -> str`** — Prepends `https://` if no protocol prefix.

- **`_static_resource_urls(static_details: dict) -> list[str]`** — Extracts and normalizes URLs from `staticDetails.resources[]`.

### `backend/router/filter.py`

Two pure functions:

- **`filter_clipping(campaigns: list[dict]) -> list[dict]`** — Returns only campaigns where `campaignType == "clipping"`. All `"ugc"` campaigns are discarded.

- **`extract_resource_links(description: str | None) -> list[str]`** — Regex extraction of Google Drive, Google Docs, YouTube, and youtu.be URLs from the description text. Pattern: `https?://(?:drive\.google\.com|docs\.google\.com|youtu\.be|youtube\.com)[^\s\]\)"]*`

### `backend/router/tagger.py`

LLM integration for sub-niche classification.

- Uses the **OpenAI Python SDK** pointed at **OpenRouter** (`base_url="https://openrouter.ai/api/v1"`).
- Model: **`x-ai/grok-4.1-fast`** (via OpenRouter).
- **`tag_sub_niche(title: str, description: str | None, category: str) -> str`**
  - System prompt: "Categorize this {category} campaign into a specific 1-2 word sub-niche."
  - User prompt includes title, category, and description.
  - `max_tokens=10`, `temperature=0` for deterministic, concise output.
  - Returns the raw LLM response stripped of whitespace.
  - On any exception, returns `"Unknown"`.

### `backend/main.py`

FastAPI application with all routes and the scrape orchestration logic.

**Pydantic Models:**
- `CampaignUpdate` — Optional `internal_status: str` and `assigned_account_id: str` for PATCH.
- `AccountCreate` — Required `niche_name: str` and `platform: str`.

**Static File Serving:**
- `app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")` — Mounted AFTER all API routes. Serves `frontend/` as static files with `html=True` so `index.html` is served at `/`.

---

## API Endpoints

### `POST /api/scrape`

Triggers the full scrape pipeline. This is the primary data ingestion endpoint.

**Response:**
```json
{ "scraped": 142, "new": 5, "updated": 137 }
```

**Pipeline steps (in order):**
1. `fetch_raw_campaigns()` — HTTP GET to ContentRewards, extract RSC payload.
2. `clean_campaigns()` — Normalize money fields, categories, platforms, descriptions.
3. `filter_clipping()` — Keep only `campaignType == "clipping"`.
4. `enrich_with_resources()` — Parallel fetch of `/discover/{id}` for each campaign to get `staticDetails.resources[]`.
5. Merge resource URLs: deduplicates static resource URLs + description-embedded URLs per campaign.
6. `get_existing_ids()` — Fetch all existing campaign IDs from DB.
7. For **new** campaigns only: call `tag_sub_niche()` to generate LLM sub-niche label.
8. `upsert_new_campaigns()` + `upsert_existing_campaigns()` — New and existing campaigns are upserted in separate batches. New campaigns include `sub_niche`; existing campaigns omit it so DB values are preserved.

### `POST /api/scrape/test`

Debug endpoint. Runs fetch + clean only (no filtering, no DB, no LLM). Returns count and first 3 raw campaigns.

**Response:**
```json
{ "count": 243, "sample": [ /* first 3 campaign objects */ ] }
```

### `GET /api/debug/raw-fields`

Debug endpoint. Shows all unique keys across raw campaign objects and first 3 samples. Useful for inspecting schema changes on the ContentRewards site.

### `GET /api/campaigns`

Returns all rows from `campaigns_clipping`, sorted by `price_per_1k_views` descending.

**Response:** Array of campaign objects with snake_case keys matching the DB schema.

### `GET /api/analytics`

Returns top 5 categories by total aggregate budget.

**Response:**
```json
[
  { "category": "Entertainment", "campaign_count": 45, "total_budget": 125000.00 },
  { "category": "Music", "campaign_count": 32, "total_budget": 98000.00 },
  ...
]
```

Aggregation is done in Python (not SQL) — fetches all `category` + `total_budget` rows and groups/sums/sorts in memory.

### `PATCH /api/campaigns/{campaign_id}`

Partial update of a campaign. Used by the frontend for status changes and account assignments.

**Request body (all fields optional):**
```json
{ "internal_status": "in_progress", "assigned_account_id": "uuid-here" }
```

**Response:** `{ "ok": true }`

### `GET /api/poll`

Lightweight endpoint used by the frontend's automatic poll loop. Makes exactly **1 HTTP request** to ContentRewards (no per-campaign fetches), fetches the set of live clipping campaign IDs, compares against IDs already in the DB, and returns whether any new campaigns exist.

**Response:**
```json
{ "has_new": false, "new_count": 0 }
```

- `has_new: true` means the frontend should trigger a full scrape.
- Completes in ~1-2 seconds.
- Does not modify the database.

### `GET /api/accounts`

Returns all rows from the `accounts` table.

### `POST /api/accounts`

Creates a new account (theme page).

**Request body:**
```json
{ "niche_name": "TechFindsDaily", "platform": "TikTok" }
```

**Response:** The created account object including generated `id`.

---

## Frontend — Detailed Reference

The frontend is a single-page application using vanilla TypeScript (compiled to JS), Tailwind CSS via CDN, and custom CSS animations. It has a dark terminal/hacker aesthetic with a teal accent color scheme.

### `frontend/index.html`

The main HTML file. Loaded directly by FastAPI's static file mount at `/`.

**Layout structure (top to bottom):**

1. **Scan-line overlay** — A fixed full-screen `<div>` with a faint repeating linear gradient that simulates CRT scan lines. `pointer-events: none`, `z-index: 9999`.

2. **Toast container** — Fixed position `top-16 right-6 z-50`. Toast notifications are appended here dynamically by `app.js`.

3. **Sticky header** (`<header>`) — `sticky top-0 z-40`. Contains:
   - "CAMPAIGN RADAR" logo text (teal, JetBrains Mono)
   - "Intelligence" label badge
   - Real-time clock display (updates every second)
   - **Last-sync label** (`#last-sync`) — hidden until first scrape completes; shows `SYNCED HH:MM:SS · NEXT HH:MM:SS` after any successful scrape (manual or auto), where NEXT indicates the next scheduled periodic scrape
   - Dark/light mode toggle button (☀/☾ icon, persists to `localStorage`)
   - "RUN SCRAPE" button — triggers `POST /api/scrape`
   - Header height: **51px** (important for sticky `<th>` offset below)

4. **Scrape log** — Hidden by default. Appears below header when a scrape is running. Shows progress text. Auto-hides 8 seconds after scrape completes.

5. **Market Overview section** — "Analytics" cards. A 5-column grid showing top 5 categories by budget. Each card displays: category name, total budget (formatted as $XXK/$X.XM), and campaign count. Cards have staggered fade-up animation on load.

6. **Add Account bar** — Inline form with: text input for niche name, platform dropdown (YouTube/TikTok/Instagram/Twitter/Facebook), ADD button. Creates entries in the `accounts` table.

7. **Filter bar** — A top row with search input, active filter count badge, FILTERS toggle button, and CLEAR button. Below it, a collapsible 3-column panel with:
   - **Category** — Checkbox labels dynamically populated from campaign data
   - **Status** — Checkbox labels: new, in_progress, completed, rejected
   - **Platforms** — Checkbox labels dynamically populated from campaign data
   - **Price/1K** — Min/max range sliders with live label showing current range
   - **Budget** — Min/max range sliders with live label showing current range
   - **Account** — Dropdown populated from the accounts list
   All filters apply client-side in real-time. Search is debounced at 200ms.

8. **Campaign Grid section** — The main data table in a bordered container.
   - Table wrapper `<div>` uses `overflow-x-clip` (not `overflow-x-auto`) so that `position: sticky` on `<th>` elements works against the page viewport rather than creating a nested scroll container.
   - **9 sticky column headers** (`<th>`) with `sticky top-[51px] z-10` — pins below the 51px header on scroll.
   - Columns: Thumbnail | Title/Brand | Category/Sub-Niche | Price/1K | Budget (progress bar) | Platforms | Resources | Status | Account
   - Thumbnail and title are clickable links to the campaign's page on ContentRewards (`https://contentrewards.com/discover/{id}`, opens in new tab). Title shows a teal hover color for visual feedback.

9. **Footer status bar** — Fixed bottom. Shows campaign count (with filter ratio when filters active) on left, clock on right.

**Tailwind custom theme** (configured inline via `tailwind.config`):

```javascript
colors: {
  terminal: {
    bg: '#0a0e17',        // Page background (very dark navy)
    surface: '#111827',    // Card/header/footer background
    surface2: '#1a2332',   // Deeper surface for inputs/badges
    border: '#1e2d4a',     // Border color
    accent: '#00d4aa',     // Primary teal accent
    'accent-dim': '#00a88a', // Dimmer teal
    amber: '#f59e0b',      // Category badges, section labels
    muted: '#6b7a99',      // Secondary text
  }
}
```

### `frontend/app.ts` / `app.js`

`app.ts` is the TypeScript source. `app.js` is the compiled output that the browser loads. They contain identical logic.

**TypeScript Interfaces:**
- `Campaign` — 15 fields matching the DB schema (all nullable except `id`)
- `AnalyticsItem` — `{ category, campaign_count, total_budget }`
- `Account` — `{ id, niche_name, platform }`
- `FilterState` — `{ search, categories: Set, statuses: Set, platforms: Set, priceMin, priceMax, budgetMin, budgetMax, accountId }`

**Global State:**
- `accounts: Account[]` — In-memory cache of all accounts. Populated on page load, updated when new accounts are created. Used to render account assignment dropdowns in every table row.
- `allCampaigns: Campaign[]` — Full unfiltered dataset from the last fetch. Used as the source for client-side filtering.
- `filters: FilterState` — Current filter state. Updated by UI controls, consumed by `applyFilters()`.
- `lastScrapeTime: Date | null` — Timestamp of the most recent successful scrape (manual or auto). Used to update the header sync label.
- `pollTimer: ReturnType<typeof setInterval> | null` — Handle for the active poll interval. Cleared during any scrape and restarted afterward.
- `POLL_INTERVAL_MS = 60_000` — Poll frequency constant (60 seconds).
- `scrapeTimer: ReturnType<typeof setInterval> | null` — Handle for the periodic full-scrape interval.
- `FULL_SCRAPE_INTERVAL_MS = 15 * 60_000` — Periodic full scrape frequency (15 minutes).
- `isScraping: boolean` — Guard flag preventing concurrent scrapes (poll-triggered, periodic, or manual).

**Key Functions:**

| Function | Description |
|----------|-------------|
| `showToast(message, type)` | Creates a temporary notification (success/error/info). Slides in from right, auto-removes after 3s. |
| `updateClock()` | Updates header + footer clocks every 1 second (HH:MM:SS, 24h format). |
| `apiFetch<T>(path, options)` | Generic fetch wrapper. Throws on non-OK responses with status + body text. |
| `fetchAnalytics()` | `GET /api/analytics` → `renderAnalytics()`. |
| `renderAnalytics(items)` | Renders 5 category cards with budget, count, staggered fade-up animation. |
| `fetchAccounts()` | `GET /api/accounts` → updates global `accounts[]` → `refreshAccountDropdowns()`. |
| `refreshAccountDropdowns()` | Updates all `.account-select` dropdowns in the table with current accounts list. |
| `buildAccountOptions(selectedId)` | Generates `<option>` HTML for account dropdowns. Includes "— none —" default. |
| `addAccount()` | Reads niche name + platform inputs → `POST /api/accounts` → updates local state + dropdowns. |
| `applyTheme(dark)` | Toggles `light-mode` class on body, updates icon (☀/☾), persists to `localStorage`. |
| `fetchCampaigns()` | `GET /api/campaigns` → stores in `allCampaigns` → `populateFilterOptions()` → `applyFilters()`. |
| `populateFilterOptions()` | Builds category/platform checkboxes from data, sets slider ranges, populates account dropdown. |
| `applyFilters()` | Filters `allCampaigns` through all active criteria → `renderCampaigns(filtered)`. Updates status bar with "X / Y campaigns". |
| `updateFilterCount()` | Counts active filter groups, shows/hides badge and CLEAR button. |
| `clearAllFilters()` | Resets all filter state, unchecks checkboxes, resets sliders, clears search → `applyFilters()`. |
| `renderCampaigns(campaigns)` | Clears tbody, builds all rows via `buildRow()`, shows table. |
| `buildRow(c)` | Builds a full `<tr>` for one campaign. Thumbnail and title are clickable links to `https://contentrewards.com/discover/{id}` (opens in new tab). Also includes: category badge + sub-niche, price/1K (teal, monospace), budget progress bar (color-coded: green ≤50%, amber 51-80%, red >80%) with spent/total text, platform badges, resource link buttons ("Link 1", "Link 2", etc. opening in new tabs), status dropdown, account assignment dropdown. |
| `updateStatus(id, status)` | `PATCH /api/campaigns/{id}` with `internal_status`. |
| `updateAccount(id, accountId)` | `PATCH /api/campaigns/{id}` with `assigned_account_id`. |
| `startPolling()` | Clears any existing poll timer, fires an immediate poll, and starts a new `setInterval` for `pollForUpdates` every 60 seconds. |
| `stopPolling()` | Clears and nulls the poll timer. Called at the start of any scrape (manual or auto) to prevent overlapping requests. |
| `startPeriodicScrape()` | Clears any existing periodic scrape timer and starts a new `setInterval` that calls `runScrape(true)` every 15 minutes. Logs the scheduled time to the console. |
| `stopPeriodicScrape()` | Clears and nulls the periodic scrape timer. |
| `pollForUpdates()` | Skips if `isScraping` is true. Calls `GET /api/poll`. If `has_new` is true, triggers `runScrape(true)`. Silently swallows errors so poll failures are invisible to the user. |
| `updateSyncLabel()` | Reads `lastScrapeTime`, formats as `SYNCED HH:MM:SS · NEXT HH:MM:SS` (24h, where NEXT = lastScrapeTime + 15min), writes it to `#last-sync`, and removes the `hidden` class. No-op if `lastScrapeTime` is null. |
| `runScrape(auto?)` | Accepts optional `auto: boolean = false`. Returns early if `isScraping` is true (prevents concurrent scrapes). Both modes: call `stopPolling()` at start, `startPolling()` + `startPeriodicScrape()` in `finally` (resets the 15-min countdown after every scrape). Manual mode: disables button, shows scrape log, shows toasts on success/error. Auto mode: completely silent — no toasts, no UI changes. Both modes on success: refresh campaigns + analytics, set `lastScrapeTime`, call `updateSyncLabel()`. |
| `flashRow(id)` | Applies green flash animation to a table row after successful update. |
| `formatCurrency(n)` | Formats numbers: `≥1M → $X.XM`, `≥1K → $X.XK`, else `$X`. |
| `escHtml(s)` | Escapes `&`, `<`, `>`, `"` for safe HTML insertion. |
| `escAttr(s)` | Escapes `"` and `'` for safe attribute insertion. |

**Event Handling:**
- Uses **event delegation** on `document` for `change` events. Detects `.status-select` and `.account-select` changes by CSS class, reads `data-id` attribute for campaign UUID, and fires the appropriate PATCH request.
- Direct listeners on `btnScrape` (click → `runScrape`), `btnAddAccount` (click → `addAccount`), `btnTheme` (click → toggle dark/light mode).
- **Filter events:** Toggle button shows/hides filter panel + rotates chevron. Search input is debounced (200ms). Category/status/platform checkboxes use event delegation per container. Price/budget sliders clamp min ≤ max on `input` event. Account dropdown on `change`. CLEAR button resets all filters.

**Initialization:**
```javascript
Promise.all([fetchAnalytics(), fetchAccounts(), fetchCampaigns()]);
startPolling();
startPeriodicScrape();
```
All three data fetches run in parallel on page load, then both the 60-second poll loop and the 15-minute periodic full scrape timer start immediately.

**Timer Summary:**

| Timer | Interval | Purpose | Resets after scrape? |
|-------|----------|---------|---------------------|
| `pollTimer` | 60s | Detect new campaigns (lightweight `GET /api/poll`) | Yes |
| `scrapeTimer` | 15 min | Full data refresh — budgets, progress, etc. (`POST /api/scrape`) | Yes |

Both timers reset after every scrape (manual, poll-triggered, or periodic) to prevent redundant requests shortly after a scrape completes.

### `frontend/styles.css`

Custom CSS beyond Tailwind utilities:

- **Scan-line overlay** (`.scan-lines`) — Fixed full-screen with faint teal repeating gradient. Hidden in light mode.
- **Animations:**
  - `fadeUp` — Cards slide up + fade in (0.4s).
  - `pulseGlow` — Teal glow pulse on scrape button while active (1.2s infinite).
  - `flashGreen` — Brief green background flash on row update (0.8s).
  - `progressFill` — Budget progress bars animate from 0 width (0.6s).
  - `toastIn` / `toastOut` — Toasts slide in/out from right (0.3s).
- **Custom scrollbar** — Thin (6px), dark track (`#0a0e17`), subtle thumb (`#1e2d4a`). Adapts in light mode.
- **Range sliders** — Custom styled track (4px, `#1e2d4a`) and thumb (14px teal circle with glow). Both `-webkit-slider-thumb` and `-moz-range-thumb` variants. Adapts in light mode.
- **Filter panel** — Chevron rotation transition (`.filter-chevron.open` rotates 180°).
- **Light mode** (`body.light-mode`) — Comprehensive CSS overrides for all `terminal-*` Tailwind utilities: backgrounds flip to white/light gray, text to dark navy, borders to soft gray, accent colors adjusted for contrast. Scan-lines hidden. Scrollbar and range sliders adapted. Row hover uses light gray instead of dark overlay. Preference persisted via `localStorage`.
- **`.hidden`** — `display: none !important` utility.

---

## Scrape Pipeline — End-to-End Flow

When the user clicks "RUN SCRAPE" (or calls `POST /api/scrape`):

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

10. Upsert campaigns to Supabase in two separate batches
    ├─ upsert_new_campaigns(): new rows with sub_niche included
    └─ upsert_existing_campaigns(): existing rows WITHOUT sub_niche column
       (prevents PostgreSQL batch-column-normalization from NULLing sub_niche)

11. Return { scraped, new, updated } counts
```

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
- Node.js (only needed if modifying TypeScript)
- A Supabase project with the `campaigns_clipping` and `accounts` tables created

### Install Dependencies

```bash
cd cr-farm-project
pip install -r requirements.txt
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
```

### Configure Environment

Create `.env` in the project root:

```env
DATABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-service-role-key
LLM_API_KEY=sk-or-v1-your-openrouter-key
PORT=8000
```

### Start the Server

```bash
uvicorn backend.main:app --reload --port 8000
```

Open `http://localhost:8000` in a browser. Click "RUN SCRAPE" to populate the database.

---

## TypeScript Compilation

The frontend source of truth is `app.ts`. The browser loads the compiled `app.js`. To recompile after editing `app.ts`:

```bash
cd cr-farm-project
npx tsc --project frontend/tsconfig.json
```

The `tsconfig.json` is in the `frontend/` directory. TypeScript is a dev dependency in `package.json`.

---

## Current Limitations & Known Constraints

1. **Browser-based timers (not push)** — The frontend runs two timers: a 60-second poll (`GET /api/poll`) for new-campaign detection and a 15-minute periodic full scrape (`POST /api/scrape`) for data refresh. Both run in the browser tab — if the tab is closed, both stop. There is no server-side scheduler, cron job, or webhook trigger.

2. **No authentication** — The dashboard and all API endpoints are unprotected. Anyone with network access to the server can read/modify data.

3. **No websocket/SSE for scrape progress** — The scrape runs synchronously in a single HTTP request. The frontend shows "SCRAPING..." but has no real-time progress updates. Long scrapes (~2-3 minutes due to per-campaign fetching) may appear to hang.

4. **Supabase client per request** — `get_client()` creates a new Supabase client on every API call. There is no connection pooling or singleton pattern.

5. **Analytics aggregation in Python** — The `GET /api/analytics` endpoint fetches all rows and aggregates in Python rather than using SQL `GROUP BY`. This works fine at current scale (~150-250 campaigns) but would not scale to thousands.

6. **No column sorting on frontend** — The campaign table is rendered in the order returned by the API (price/1K descending). Client-side filtering and search are available via the filter bar, but there is no clickable column sorting.

7. **LLM tagging is sequential** — Sub-niche tagging for new campaigns is done one-at-a-time in a loop (not batched or parallelized), adding latency proportional to the number of new campaigns.

8. **No error retry logic** — Failed HTTP requests (to ContentRewards or OpenRouter) are not retried. A single failure during enrichment silently results in empty resource links for that campaign.

9. **Rate limiting is minimal** — Per-campaign detail fetching uses 5 parallel workers with 100ms sleep. There is no exponential backoff or circuit breaker if ContentRewards rate-limits requests.

10. **No data validation on frontend** — Campaign data from the API is rendered directly. Malformed data (e.g., null where a number is expected) could cause rendering issues.
