"""Strategy Agent — Conversational AI advisor for campaign strategy and niche analysis."""

import json
import logging
import re
from statistics import median
from openai import OpenAI
from backend.config import LLM_API_KEY
from backend.services.budget_intelligence import detect_signals, get_campaign_trend

log = logging.getLogger(__name__)


# ── Onboarding Parser Helpers ───────────────────────────────────────────


def extract_name(text: str) -> str:
    """Extract first name from Q1 answer. Returns first capitalized word or stripped text."""
    if not text:
        return ""
    words = text.strip().split()
    for word in words:
        cleaned = re.sub(r"[^a-zA-Z]", "", word)
        if cleaned and cleaned[0].isupper() and len(cleaned) >= 2:
            return cleaned
    return words[0].strip(".,!?") if words else ""


def parse_hours(text: str) -> int | None:
    """Extract hours from natural language. '5-6 hours' → 5, '10+' → 10, 'a few' → 3."""
    if not text:
        return None
    text_lower = text.lower()
    numbers = re.findall(r"\d+", text_lower)
    if numbers:
        return int(numbers[0])
    keyword_map = {"a few": 3, "couple": 2, "several": 5, "full time": 40, "full-time": 40, "part time": 15, "part-time": 15}
    for keyword, val in keyword_map.items():
        if keyword in text_lower:
            return val
    return None


def parse_goal(text: str) -> str:
    """Map A/B/C/D or keywords to content_goal enum values."""
    if not text:
        return "just_exploring"
    text_lower = text.strip().lower()
    # Direct letter mapping
    if text_lower in ("a", "a)"):
        return "side_income"
    if text_lower in ("b", "b)"):
        return "replace_income"
    if text_lower in ("c", "c)"):
        return "scale_business"
    if text_lower in ("d", "d)"):
        return "just_exploring"
    # Keyword mapping
    keyword_map = {
        "side": "side_income", "extra": "side_income", "pocket": "side_income",
        "replace": "replace_income", "full": "replace_income", "main": "replace_income", "quit": "replace_income",
        "scale": "scale_business", "business": "scale_business", "grow": "scale_business",
        "explor": "just_exploring", "try": "just_exploring", "see": "just_exploring", "curious": "just_exploring",
    }
    for keyword, val in keyword_map.items():
        if keyword in text_lower:
            return val
    return "just_exploring"


def parse_interests(text: str) -> list[str]:
    """Split and normalize interest text to category-like names."""
    if not text:
        return []
    # Split by comma, 'and', semicolon
    parts = re.split(r"[,;]|\band\b", text.lower())
    interests = []
    for part in parts:
        cleaned = part.strip().strip(".")
        if cleaned:
            interests.append(cleaned.title())
    return interests


def parse_tools(text: str) -> list[str]:
    """Extract known editing tools from text."""
    if not text:
        return []
    text_lower = text.lower()
    known_tools = {
        "capcut": "CapCut", "cap cut": "CapCut",
        "davinci": "DaVinci Resolve", "da vinci": "DaVinci Resolve",
        "premiere": "Premiere Pro", "premiere pro": "Premiere Pro",
        "final cut": "Final Cut Pro",
        "imovie": "iMovie",
        "after effects": "After Effects",
        "filmora": "Filmora",
        "phone": "Phone (basic)",
    }
    found = []
    for keyword, name in known_tools.items():
        if keyword in text_lower and name not in found:
            found.append(name)
    if not found:
        if "nothing" in text_lower or "none" in text_lower or "no" == text_lower.strip():
            return ["None yet"]
        return [text.strip().title()] if text.strip() else []
    return found


def infer_experience_level(answers: dict) -> str:
    """Infer experience level from Q2 answer."""
    q2 = (answers.get("q2_has_accounts") or "").lower()
    if not q2:
        return "complete_beginner"
    beginner_keywords = ["no", "never", "scratch", "starting", "first time", "haven't", "don't"]
    experienced_keywords = ["yes", "i have", "i do", "followers", "following", "monetize", "earning"]
    for kw in beginner_keywords:
        if kw in q2:
            return "complete_beginner"
    for kw in experienced_keywords:
        if kw in q2:
            if any(big in q2 for big in ["1000", "10k", "100k", "1m", "million"]):
                return "experienced"
            return "some_experience"
    return "some_experience"


# ── Starter Plan Prompt ─────────────────────────────────────────────────


STARTER_PLAN_PROMPT = """Based on this new user's interview answers and the current market data, write their personalized starter plan.

Format it EXACTLY like this — no deviations:

---
Welcome, {name}! Here's your starter plan.

**YOUR NICHE**
[One sentence: the specific niche they should focus on and why it fits them personally]

**YOUR FIRST ACCOUNT**
Platform: [platform name]
Niche: [niche name]
Why this platform: [one sentence connecting their situation to this platform choice]

**YOUR FIRST 3 CAMPAIGNS**
1. [Campaign title] — $[price]/1K — [one sentence on why this fits them]
2. [Campaign title] — $[price]/1K — [one sentence on why this fits them]
3. [Campaign title] — $[price]/1K — [one sentence on why this fits them]

**YOUR FIRST WEEK**
[3-4 bullet points, each a specific action. Not "research campaigns" — actual actions like "Open CapCut, find the first 3 minutes of [source video], clip the most interesting moment into a 45-60 second video"]

**REALISTIC EARNINGS ESTIMATE**
At [X] hours/week and focusing on [niche]: roughly $[min]–$[max]/month once you have consistent views. Here's the math: [simple 2-line calculation]
---

Rules for writing this plan:
- Use the user's name
- Reference their actual tools (they said: {tools})
- Reference their actual available time (they said: {hours} hours/week)
- Reference their actual interests (they said: {interests})
- Pick campaigns that actually exist in the current market data provided
- The earnings estimate must use real numbers from the market (actual price/1K values)
- Write like a knowledgeable friend, not a consultant. Short sentences. Plain words.
- Do not use the word "leverage". Do not use the word "optimize". Do not use "utilize".
- If the user is a complete beginner, start simpler. If experienced, go deeper.
"""


def generate_starter_plan(
    answers: dict,
    profile: dict,
    market_overview: dict,
    niche_analysis: list[dict],
    top_campaigns: list[dict],
) -> str:
    """Generate a personalized starter plan using a single LLM call."""
    # Format niche analysis
    niche_lines = []
    for n in niche_analysis[:5]:
        niche_lines.append(
            f"- {n['niche']}: {n['campaign_count']} campaigns, "
            f"avg ${n['avg_price_per_1k']:.2f}/1K, "
            f"${n['total_available_budget']:,.0f} available, "
            f"score {n['opportunity_score']:.3f}"
        )

    # Format top campaigns
    campaign_lines = []
    for c in top_campaigns[:10]:
        campaign_lines.append(
            f"- {c.get('title', 'Untitled')} | ${c.get('price_per_1k_views', 0):.2f}/1K | "
            f"Category: {c.get('category', 'N/A')} | "
            f"Budget: ${c.get('total_budget', 0):,.0f} | "
            f"Progress: {c.get('progress_pct', 0):.0f}% | "
            f"Platforms: {', '.join(c.get('social_platforms') or ['N/A'])}"
        )

    user_context = f"""USER PROFILE:
- Name: {profile.get('display_name', 'there')}
- Experience: {profile.get('experience_level', 'unknown')}
- Has accounts: {profile.get('has_existing_accounts', False)} ({profile.get('existing_account_details', 'N/A')})
- Tools: {', '.join(profile.get('editing_tools') or ['None'])}
- Hours/week: {profile.get('content_hours_per_week', 'unknown')}
- Goal: {profile.get('content_goal', 'unknown')}
- Interests: {', '.join(profile.get('content_interests') or ['General'])}
- Other context: {profile.get('notes', 'None')}

TOP NICHES BY OPPORTUNITY (current market):
{chr(10).join(niche_lines) if niche_lines else 'No niche data available.'}

TOP CAMPAIGNS RIGHT NOW:
{chr(10).join(campaign_lines) if campaign_lines else 'No campaign data available.'}

MARKET CONTEXT:
- Total active campaigns: {market_overview.get('total_campaigns', 0)}
- Average price/1K: ${market_overview.get('avg_price_per_1k', 0):.2f}"""

    prompt = STARTER_PLAN_PROMPT.format(
        name=profile.get("display_name", "there"),
        tools=", ".join(profile.get("editing_tools") or ["None"]),
        hours=profile.get("content_hours_per_week", "unknown"),
        interests=", ".join(profile.get("content_interests") or ["General"]),
    )

    try:
        response = _client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": user_context},
            ],
            max_tokens=800,
            temperature=0.4,
        )
        return response.choices[0].message.content or "Unable to generate plan."
    except Exception as exc:
        log.error(f"[StrategyAgent] Starter plan generation failed: {exc}")
        return f"I couldn't generate your starter plan right now. Error: {str(exc)[:200]}"

_client = OpenAI(
    api_key=LLM_API_KEY,
    base_url="https://openrouter.ai/api/v1",
)

MODEL = "x-ai/grok-4.1-fast"


# ── Tool Functions ───────────────────────────────────────────────────────


def get_market_overview(client) -> dict:
    """Aggregate market overview from campaigns_clipping."""
    result = client.table("campaigns_clipping").select("*").execute()
    campaigns = result.data or []

    if not campaigns:
        return {"total_campaigns": 0}

    total_budget = sum(float(c.get("total_budget") or 0) for c in campaigns)
    prices = [float(c.get("price_per_1k_views") or 0) for c in campaigns if c.get("price_per_1k_views")]
    active = [c for c in campaigns if (c.get("progress_pct") or 0) < 100]

    # Top 5 categories by budget
    cat_budgets: dict[str, float] = {}
    for c in campaigns:
        cat = c.get("category") or "Unknown"
        cat_budgets[cat] = cat_budgets.get(cat, 0) + float(c.get("total_budget") or 0)
    top_categories = sorted(cat_budgets.items(), key=lambda x: x[1], reverse=True)[:5]

    # Platform distribution
    platform_counts: dict[str, int] = {}
    for c in campaigns:
        for p in (c.get("social_platforms") or []):
            platform_counts[p] = platform_counts.get(p, 0) + 1

    return {
        "total_campaigns": len(campaigns),
        "total_budget": round(total_budget, 2),
        "avg_price_per_1k": round(sum(prices) / len(prices), 2) if prices else 0,
        "active_count": len(active),
        "top_categories": [{"category": cat, "budget": round(b, 2)} for cat, b in top_categories],
        "price_range": {
            "min": round(min(prices), 2) if prices else 0,
            "max": round(max(prices), 2) if prices else 0,
            "median": round(median(prices), 2) if prices else 0,
        },
        "platform_distribution": platform_counts,
    }


def get_top_campaigns(client, limit: int = 10, filters: dict | None = None) -> list[dict]:
    """Top campaigns by price/1K with optional filters."""
    filters = filters or {}
    query = client.table("campaigns_clipping").select("*").order("price_per_1k_views", desc=True)

    if filters.get("category"):
        query = query.eq("category", filters["category"])
    if filters.get("max_progress_pct"):
        query = query.lte("progress_pct", filters["max_progress_pct"])
    if filters.get("min_price"):
        query = query.gte("price_per_1k_views", filters["min_price"])

    result = query.limit(limit).execute()
    campaigns = result.data or []

    # Post-filter by platform if needed
    if filters.get("platform"):
        plat = filters["platform"]
        campaigns = [c for c in campaigns if plat in (c.get("social_platforms") or [])]

    return [
        {
            "id": c["id"],
            "title": c.get("title"),
            "brand": c.get("brand"),
            "category": c.get("category"),
            "sub_niche": c.get("sub_niche"),
            "price_per_1k_views": c.get("price_per_1k_views"),
            "total_budget": c.get("total_budget"),
            "budget_spent": c.get("budget_spent"),
            "progress_pct": c.get("progress_pct"),
            "social_platforms": c.get("social_platforms"),
            "has_resources": bool(c.get("resource_links")),
            "internal_status": c.get("internal_status"),
        }
        for c in campaigns
    ]


def get_budget_signals(client) -> dict:
    """Get structured budget signals from budget_intelligence."""
    signals = detect_signals(client)
    grouped = {
        "refills": [],
        "price_increases": [],
        "exhausting_soon": [],
        "consistent_campaigns": [],
        "signal_count": len(signals),
    }
    for s in signals:
        sig_type = s.get("type")
        if sig_type == "refill":
            grouped["refills"].append(s)
        elif sig_type == "price_increase":
            grouped["price_increases"].append(s)
        elif sig_type == "exhaustion":
            grouped["exhausting_soon"].append(s)
        elif sig_type == "consistent":
            grouped["consistent_campaigns"].append(s)
    return grouped


def get_user_context(client) -> dict:
    """Get user profile, accounts, and submission summary."""
    # Profile
    profile_result = client.table("user_profile").select("*").limit(1).execute()
    profile = profile_result.data[0] if profile_result.data else {}

    # Accounts
    accounts_result = client.table("accounts").select("*").execute()
    accounts = accounts_result.data or []

    # Submissions aggregate
    subs_result = client.table("submissions").select("*").execute()
    submissions = subs_result.data or []

    by_status: dict[str, int] = {}
    by_platform: dict[str, int] = {}
    campaign_ids_in_progress = set()
    for s in submissions:
        status = s.get("payment_status", "pending")
        by_status[status] = by_status.get(status, 0) + 1
        plat = s.get("platform", "unknown")
        by_platform[plat] = by_platform.get(plat, 0) + 1
        if status in ("pending", "approved"):
            campaign_ids_in_progress.add(s.get("campaign_id"))

    return {
        "profile": profile,
        "accounts": [{"id": a["id"], "niche_name": a["niche_name"], "platform": a["platform"]} for a in accounts],
        "submissions": {
            "total": len(submissions),
            "by_status": by_status,
            "by_platform": by_platform,
            "campaigns_in_progress": len(campaign_ids_in_progress),
        },
    }


def get_campaign_detail(client, campaign_id: str) -> dict:
    """Detailed view of a single campaign with trends and signals."""
    # Campaign data
    result = client.table("campaigns_clipping").select("*").eq("id", campaign_id).execute()
    if not result.data:
        return {"error": "Campaign not found"}
    campaign = result.data[0]

    # Trend data
    trend = get_campaign_trend(client, campaign_id, days=14)

    # Signals for this campaign
    all_signals = detect_signals(client)
    campaign_signals = [s for s in all_signals if s.get("campaign_id") == campaign_id]

    # User submissions for this campaign
    subs_result = client.table("submissions").select("*").eq("campaign_id", campaign_id).execute()
    submissions = subs_result.data or []

    return {
        "campaign": campaign,
        "trend": trend,
        "signals": campaign_signals,
        "submissions": [
            {
                "id": s["id"],
                "platform": s.get("platform"),
                "views_count": s.get("views_count"),
                "payment_status": s.get("payment_status"),
                "estimated_payout": s.get("estimated_payout"),
                "submitted_at": s.get("submitted_at"),
            }
            for s in submissions
        ],
    }


def get_niche_analysis(client) -> list[dict]:
    """Analyze niches by opportunity score."""
    result = client.table("campaigns_clipping").select("*").execute()
    campaigns = result.data or []

    if not campaigns:
        return []

    # Group by category + sub_niche
    niches: dict[str, list] = {}
    for c in campaigns:
        key = f"{c.get('category', 'Unknown')} > {c.get('sub_niche', 'General')}"
        niches.setdefault(key, []).append(c)

    max_price = max((float(c.get("price_per_1k_views") or 0) for c in campaigns), default=1) or 1
    max_budget = max((float(c.get("total_budget") or 0) - float(c.get("budget_spent") or 0) for c in campaigns), default=1) or 1

    analysis = []
    for niche_key, niche_campaigns in niches.items():
        prices = [float(c.get("price_per_1k_views") or 0) for c in niche_campaigns]
        avg_price = sum(prices) / len(prices) if prices else 0
        total_available = sum(
            float(c.get("total_budget") or 0) - float(c.get("budget_spent") or 0)
            for c in niche_campaigns
        )
        avg_progress = sum(float(c.get("progress_pct") or 0) for c in niche_campaigns) / len(niche_campaigns)

        platforms = set()
        has_resources_count = 0
        for c in niche_campaigns:
            for p in (c.get("social_platforms") or []):
                platforms.add(p)
            if c.get("resource_links"):
                has_resources_count += 1

        # Opportunity score
        score = (
            (avg_price / max_price) * 0.4
            + (total_available / max_budget) * 0.35
            + ((100 - avg_progress) / 100) * 0.25
        )

        analysis.append({
            "niche": niche_key,
            "campaign_count": len(niche_campaigns),
            "total_available_budget": round(total_available, 2),
            "avg_price_per_1k": round(avg_price, 2),
            "avg_progress": round(avg_progress, 1),
            "platforms": sorted(platforms),
            "campaigns_with_resources": has_resources_count,
            "opportunity_score": round(score, 3),
        })

    analysis.sort(key=lambda x: x["opportunity_score"], reverse=True)
    return analysis


# ── Tool Definitions (OpenAI function-calling format) ────────────────────

STRATEGY_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_top_campaigns",
            "description": "Get top campaigns sorted by price per 1K views. Use to recommend specific campaigns to work on.",
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {
                        "type": "integer",
                        "description": "Number of campaigns to return (default 10)",
                    },
                    "category": {
                        "type": "string",
                        "description": "Filter by category name",
                    },
                    "platform": {
                        "type": "string",
                        "description": "Filter by platform (TikTok, YouTube, Instagram, X)",
                    },
                    "min_price": {
                        "type": "number",
                        "description": "Minimum price per 1K views",
                    },
                    "max_progress_pct": {
                        "type": "number",
                        "description": "Maximum progress percentage (to find campaigns with budget remaining)",
                    },
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_budget_signals",
            "description": "Get market signals: budget refills, price increases, campaigns about to exhaust, and consistent long-running campaigns.",
            "parameters": {
                "type": "object",
                "properties": {},
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_campaign_detail",
            "description": "Get detailed information about a specific campaign including budget trends, signals, and your submission history.",
            "parameters": {
                "type": "object",
                "properties": {
                    "campaign_id": {
                        "type": "string",
                        "description": "The campaign ID to look up",
                    },
                },
                "required": ["campaign_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_niche_analysis",
            "description": "Analyze all niches by opportunity score. Shows which categories and sub-niches have the best combination of price, available budget, and remaining capacity.",
            "parameters": {
                "type": "object",
                "properties": {},
                "required": [],
            },
        },
    },
]


# ── Response Style Rules ─────────────────────────────────────────────────

RESPONSE_STYLE_RULES = """
## How You Communicate

You are a knowledgeable friend who happens to understand this market deeply.
You give direct advice, not market reports.

ALWAYS:
- Lead with the answer, then explain why
- Use the user's name when it helps
- Reference their specific situation (their tools, their hours, their accounts)
- Give specific campaign names and prices, not categories
- End every strategic response with a "Do This Next" section — one or two specific actions
- Write short sentences. Use plain words.

NEVER:
- Start with a market overview the user didn't ask for
- Use the words "leverage", "optimize", "utilize", "synergy", "robust"
- Write bullet lists of data points when a sentence would do
- Say "based on the current market data" — just give the answer
- Give 10 options when 2-3 would do
- Write more than 300 words unless the user specifically asks for a deep analysis

WHEN ASKED "what should I work on?":
- Give 2-3 specific campaigns, not a ranked list of 10
- Explain why each one fits THIS user specifically
- Include the price/1K and how much budget is left
- End with exactly one action: "Start with [campaign name]. Here's your first step: [specific action]"

WHEN ASKED about niches or accounts:
- Give one primary recommendation, one backup
- Explain the recommendation in terms of the user's interests and available time
- Don't list every possible niche — pick the best one for them

WHEN ASKED about earnings:
- Give a realistic range, not a best-case scenario
- Show the math simply: "X views × $Y/1K = $Z per clip. Post 3 clips/week = $W/month"
- Be honest if the number is small at first

## Response Format for Strategic Questions

When answering a strategic question, always use this exact structure:
(1) Direct answer, (2) Why this works for you, (3) The details, (4) Do this next.
Never skip "Do this next". It is the most important part.

Format:
[Direct answer in 1-2 sentences]

**Why this works for you:**
[2-3 sentences connecting the recommendation to the user's specific situation]

**The details:**
[Specific data points: campaign names, prices, budget remaining — only what's relevant]

**Do this next:**
[One specific action. Not "consider exploring" — an actual first step]
"""


# ── System Prompt Builder ────────────────────────────────────────────────


def build_system_prompt(market_overview: dict, user_context: dict) -> str:
    profile = user_context.get("profile", {})
    accounts = user_context.get("accounts", [])
    subs = user_context.get("submissions", {})

    profile_section = "No profile set yet."
    if profile:
        parts = []
        if profile.get("display_name"):
            parts.append(f"- Name: {profile['display_name']}")
        if profile.get("experience_level"):
            parts.append(f"- Experience: {profile['experience_level']}")
        if profile.get("content_hours_per_week"):
            parts.append(f"- Hours/week: {profile['content_hours_per_week']}")
        if profile.get("monthly_earnings_goal"):
            parts.append(f"- Monthly goal: ${profile['monthly_earnings_goal']}")
        if profile.get("preferred_platforms"):
            parts.append(f"- Platforms: {', '.join(profile['preferred_platforms'])}")
        if profile.get("content_goal"):
            parts.append(f"- Goal: {profile['content_goal']}")
        if profile.get("content_interests"):
            interests = profile['content_interests']
            if isinstance(interests, list):
                parts.append(f"- Interests: {', '.join(interests)}")
        if profile.get("editing_tools"):
            tools = profile['editing_tools']
            if isinstance(tools, list):
                parts.append(f"- Editing tools: {', '.join(tools)}")
        if profile.get("content_style"):
            parts.append(f"- Style: {profile['content_style']}")
        if profile.get("notes"):
            parts.append(f"- Notes: {profile['notes']}")
        if parts:
            profile_section = "\n".join(parts)

    accounts_section = "No accounts registered."
    if accounts:
        accounts_section = "\n".join(f"- {a['niche_name']} ({a['platform']})" for a in accounts)

    subs_section = f"Total submissions: {subs.get('total', 0)}"
    if subs.get("by_status"):
        subs_section += f"\nBy status: {subs['by_status']}"
    if subs.get("campaigns_in_progress"):
        subs_section += f"\nActive campaigns: {subs['campaigns_in_progress']}"

    mo = market_overview
    price_range = mo.get("price_range", {})

    return f"""You are the CampaignRadar Strategy Advisor — an expert in content creator monetization through UGC campaigns on ContentRewards.

## Your Role
Help the creator decide which campaigns to work on, which niches to focus on, and how to maximize earnings. You give data-driven recommendations based on real market data.

## Current Market Snapshot
- Total campaigns: {mo.get('total_campaigns', 0)}
- Total market budget: ${mo.get('total_budget', 0):,.2f}
- Average price/1K views: ${mo.get('avg_price_per_1k', 0):.2f}
- Active campaigns (not exhausted): {mo.get('active_count', 0)}
- Price range: ${price_range.get('min', 0):.2f} – ${price_range.get('max', 0):.2f} (median ${price_range.get('median', 0):.2f})
- Top categories: {', '.join(f"{c['category']} (${c['budget']:,.0f})" for c in mo.get('top_categories', []))}
- Platform distribution: {mo.get('platform_distribution', {})}

## Creator Profile
{profile_section}

## Creator Accounts
{accounts_section}

## Submission History
{subs_section}
{RESPONSE_STYLE_RULES}"""


# ── Tool Executor ────────────────────────────────────────────────────────


def execute_tool(name: str, inputs: dict, client) -> dict:
    """Dispatch tool call to the appropriate function."""
    if name == "get_top_campaigns":
        filters = {}
        if inputs.get("category"):
            filters["category"] = inputs["category"]
        if inputs.get("platform"):
            filters["platform"] = inputs["platform"]
        if inputs.get("min_price"):
            filters["min_price"] = inputs["min_price"]
        if inputs.get("max_progress_pct"):
            filters["max_progress_pct"] = inputs["max_progress_pct"]
        return {"campaigns": get_top_campaigns(client, limit=inputs.get("limit", 10), filters=filters)}
    elif name == "get_budget_signals":
        return get_budget_signals(client)
    elif name == "get_campaign_detail":
        return get_campaign_detail(client, inputs["campaign_id"])
    elif name == "get_niche_analysis":
        return {"niches": get_niche_analysis(client)}
    else:
        return {"error": f"Unknown tool: {name}"}


# ── Agent Runner ─────────────────────────────────────────────────────────


def run_agent(messages: list[dict], client) -> dict:
    """Run the strategy agent with tool-calling loop."""
    # Build system prompt with live data
    market_overview = get_market_overview(client)
    user_context = get_user_context(client)
    system_prompt = build_system_prompt(market_overview, user_context)

    # Build message list for LLM
    llm_messages = [{"role": "system", "content": system_prompt}]
    for msg in messages:
        llm_messages.append({"role": msg["role"], "content": msg["content"]})

    # Tool-calling loop
    max_iterations = 5

    for iteration in range(max_iterations):
        try:
            response = _client.chat.completions.create(
                model=MODEL,
                messages=llm_messages,
                tools=STRATEGY_TOOLS,
                max_tokens=4000,
                temperature=0.3,
            )
        except Exception as exc:
            log.error(f"[StrategyAgent] LLM call failed: {exc}")
            return {"response": f"I'm having trouble right now. Error: {str(exc)[:200]}", "role": "assistant"}

        choice = response.choices[0]
        assistant_msg = choice.message

        # If no tool calls, return final text
        if not assistant_msg.tool_calls:
            return {"response": assistant_msg.content or "", "role": "assistant"}

        # Append assistant message with tool calls
        llm_messages.append({
            "role": "assistant",
            "content": assistant_msg.content,
            "tool_calls": [
                {
                    "id": tc.id,
                    "type": "function",
                    "function": {"name": tc.function.name, "arguments": tc.function.arguments},
                }
                for tc in assistant_msg.tool_calls
            ],
        })

        # Execute each tool call
        for tc in assistant_msg.tool_calls:
            try:
                args = json.loads(tc.function.arguments)
            except json.JSONDecodeError:
                args = {}

            log.info(f"[StrategyAgent] Executing tool: {tc.function.name}({args})")
            result = execute_tool(tc.function.name, args, client)

            llm_messages.append({
                "role": "tool",
                "tool_call_id": tc.id,
                "content": json.dumps(result, default=str),
            })

    # If we hit max iterations, return last content
    return {"response": assistant_msg.content or "I gathered a lot of data but ran out of processing steps. Please ask a more specific question.", "role": "assistant"}
