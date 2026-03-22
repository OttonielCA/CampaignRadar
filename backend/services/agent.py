"""Strategy Agent — Conversational AI advisor for campaign strategy and niche analysis."""

import json
import logging
from statistics import median
from openai import OpenAI
from backend.config import LLM_API_KEY
from backend.services.budget_intelligence import detect_signals, get_campaign_trend

log = logging.getLogger(__name__)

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


# ── System Prompt Builder ────────────────────────────────────────────────


def build_system_prompt(market_overview: dict, user_context: dict) -> str:
    profile = user_context.get("profile", {})
    accounts = user_context.get("accounts", [])
    subs = user_context.get("submissions", {})

    profile_section = "No profile set yet."
    if profile:
        parts = []
        if profile.get("content_hours_per_week"):
            parts.append(f"- Hours/week: {profile['content_hours_per_week']}")
        if profile.get("monthly_earnings_goal"):
            parts.append(f"- Monthly goal: ${profile['monthly_earnings_goal']}")
        if profile.get("preferred_platforms"):
            parts.append(f"- Platforms: {', '.join(profile['preferred_platforms'])}")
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

## Guidelines
1. Always reference specific campaign names, prices, and budgets — never be vague.
2. When recommending campaigns, explain WHY (price, budget remaining, niche fit, signal activity).
3. Use budget signals (refills, price changes) as key decision factors.
4. Consider the creator's profile (platforms, hours, goals) when making recommendations.
5. Format responses with markdown: headers, bullet points, bold for emphasis.
6. Be concise but thorough — prioritize actionable advice.
7. If the creator hasn't set a profile, gently suggest they do so for better recommendations.
8. When discussing earnings potential, be realistic based on actual price/1K rates.
9. Use tools proactively to back up your recommendations with data."""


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
