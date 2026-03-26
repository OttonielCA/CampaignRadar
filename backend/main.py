import logging
import threading
import time
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, field_validator
from typing import Literal, Optional

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)

from backend.scraper.fetch import fetch_raw_campaigns, clean_campaigns, enrich_with_resources
from backend.router.filter import filter_clipping, extract_resource_links
from backend.router.tagger import tag_sub_niche
from backend.database import get_client
from backend.database import crud
from backend.database.crud import get_existing_ids, get_existing_sub_niches, get_existing_user_fields, upsert_new_campaigns, upsert_existing_campaigns, archive_removed_campaigns
from backend.services.optic import analyze_captions, parse_captions, STYLE_PRESETS, build_image_prompt
from backend.services.image_gen import generate_image, MODEL_TIERS
from backend.database import crud_optic
from backend.services import optic_agent, remotion_render, agent
from backend.services.budget_intelligence import take_daily_snapshot, get_campaign_trend, get_all_sparklines, detect_signals
from backend.database import crud_strategy


class CampaignUpdate(BaseModel):
    internal_status: str | None = None
    assigned_account_id: str | None = None


class AccountCreate(BaseModel):
    niche_name: str
    platform: str


VALID_PLATFORMS = ("TikTok", "YouTube", "Instagram", "X")
VALID_PAYMENT_STATUSES = ("pending", "approved", "paid", "rejected")


class SubmissionCreate(BaseModel):
    campaign_id: str
    account_id: str | None = None
    submitted_url: str
    platform: Literal["TikTok", "YouTube", "Instagram", "X"]
    views_count: int = 0
    notes: str | None = None

    @field_validator("submitted_url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        v = v.strip()
        if not v.startswith(("https://", "http://")):
            raise ValueError("URL must start with http:// or https://")
        if len(v) > 2048:
            raise ValueError("URL must be 2048 characters or less")
        return v

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, v: str | None) -> str | None:
        if v and len(v) > 5000:
            raise ValueError("Notes must be 5000 characters or less")
        return v

    @field_validator("views_count")
    @classmethod
    def validate_views(cls, v: int) -> int:
        if v < 0:
            raise ValueError("Views count cannot be negative")
        return v


class SubmissionUpdate(BaseModel):
    views_count: int | None = None
    payment_status: Literal["pending", "approved", "paid", "rejected"] | None = None
    actual_payout: float | None = None
    notes: str | None = None

    @field_validator("views_count")
    @classmethod
    def validate_views(cls, v: int | None) -> int | None:
        if v is not None and v < 0:
            raise ValueError("Views count cannot be negative")
        return v

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, v: str | None) -> str | None:
        if v and len(v) > 5000:
            raise ValueError("Notes must be 5000 characters or less")
        return v

    @field_validator("actual_payout")
    @classmethod
    def validate_payout(cls, v: float | None) -> float | None:
        if v is not None and v < 0:
            raise ValueError("Payout cannot be negative")
        return v

POLL_INTERVAL = 60        # seconds between poll checks
FULL_SCRAPE_INTERVAL = 900  # 15 minutes between forced full scrapes
_scrape_loop_stop = threading.Event()


def _scrape_loop():
    """Background loop: initial scrape, then poll every 60s, full scrape every 15min."""
    log.info("[ScrapeLoop] Starting — initial scrape...")
    try:
        result = run_scrape_pipeline()
        log.info(f"[ScrapeLoop] Initial scrape done: {result['scraped']} campaigns "
                 f"({result['new']} new, {result['archived']} archived)")
    except Exception as exc:
        log.error(f"[ScrapeLoop] Initial scrape failed: {exc}")

    last_full_scrape = time.time()

    while not _scrape_loop_stop.is_set():
        _scrape_loop_stop.wait(POLL_INTERVAL)
        if _scrape_loop_stop.is_set():
            break

        try:
            from backend.scraper.fetch import fetch_campaign_ids
            live_ids = fetch_campaign_ids()
            db = get_client()
            existing_ids = get_existing_ids(db)
            new_ids = live_ids - existing_ids
            ended_ids = existing_ids - live_ids

            archived_count = 0
            if ended_ids:
                archived_count = archive_removed_campaigns(db, live_ids)

            log.info(f"[ScrapeLoop] Poll: {len(new_ids)} new, {archived_count} archived")

            should_scrape = len(new_ids) > 0
            if not should_scrape and time.time() - last_full_scrape >= FULL_SCRAPE_INTERVAL:
                log.info(f"[ScrapeLoop] {FULL_SCRAPE_INTERVAL}s since last full scrape — triggering")
                should_scrape = True

            if should_scrape:
                result = run_scrape_pipeline()
                last_full_scrape = time.time()
                log.info(f"[ScrapeLoop] Scrape done: {result['scraped']} campaigns "
                         f"({result['new']} new, {result['archived']} archived)")

        except Exception as exc:
            log.error(f"[ScrapeLoop] Error: {exc}")


@asynccontextmanager
async def lifespan(app):
    _scrape_loop_stop.clear()
    thread = threading.Thread(target=_scrape_loop, daemon=True, name="scrape-loop")
    thread.start()
    log.info("[ScrapeLoop] Background thread started")
    yield
    _scrape_loop_stop.set()
    log.info("[ScrapeLoop] Background thread stopping")


app = FastAPI(title="CampaignRadar API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/scrape/test")
def scrape_test():
    """Fetch, clean, and return the first 3 campaigns — no DB required."""
    try:
        raw, mix_lookup = fetch_raw_campaigns()
        campaigns = clean_campaigns(raw, mix_lookup)
        return {"count": len(campaigns), "sample": campaigns[:3]}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/debug/raw-fields")
def debug_raw_fields():
    """Show all keys present in raw campaign data (first 3 campaigns)."""
    try:
        raw, _ = fetch_raw_campaigns()
        return {
            "all_keys": sorted(set(k for c in raw for k in c.keys())),
            "sample": raw[:3],
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


def run_scrape_pipeline() -> dict:
    """Full pipeline: scrape → filter → tag → upsert → archive. Returns summary."""
    raw, mix_lookup = fetch_raw_campaigns()
    campaigns = clean_campaigns(raw, mix_lookup)
    clipping = filter_clipping(campaigns)

    # Fetch per-campaign staticDetails.resources[] in parallel
    log.info(f"Enriching {len(clipping)} campaigns with per-campaign resource details...")
    clipping = enrich_with_resources(clipping)

    # Merge static resource URLs + description-embedded URLs (deduplicated)
    for c in clipping:
        static_urls = c.pop('_static_resource_urls', [])
        desc_urls = extract_resource_links(c.get("description"))
        seen = set()
        merged = []
        for url in static_urls + desc_urls:
            if url not in seen:
                seen.add(url)
                merged.append(url)
        c["resource_links"] = merged

    db = get_client()
    existing_ids = get_existing_ids(db)
    sub_niche_lookup = get_existing_sub_niches(db)
    user_fields_lookup = get_existing_user_fields(db)
    log.info(f"Existing in DB: {len(existing_ids)} | Clipping to process: {len(clipping)}")

    new_campaigns = []
    existing_campaigns = []
    for i, c in enumerate(clipping):
        if c.get("id") not in existing_ids:
            log.info(f"[{i+1}/{len(clipping)}] Tagging new: {c.get('title', '')[:50]}")
            c["sub_niche"] = tag_sub_niche(
                c.get("title", ""),
                c.get("description"),
                c.get("category", ""),
            )
            log.info(f"  → sub_niche: {c['sub_niche']}")
            new_campaigns.append(c)
        else:
            existing_campaigns.append(c)

    log.info(f"Upserting {len(new_campaigns)} new + {len(existing_campaigns)} existing rows...")
    upsert_new_campaigns(db, new_campaigns, user_fields_lookup)
    upsert_existing_campaigns(db, existing_campaigns, sub_niche_lookup, user_fields_lookup)
    log.info("Upsert complete.")

    # Archive campaigns that are no longer on ContentRewards
    live_ids = {c.get("id") for c in clipping}
    archived_count = archive_removed_campaigns(db, live_ids)
    if archived_count > 0:
        log.info(f"Archived {archived_count} campaigns that are no longer live")

    # Take daily budget snapshot
    snapshot_count = take_daily_snapshot(db)
    log.info(f"Budget snapshots: {snapshot_count} campaigns recorded")

    new_count = len(new_campaigns)
    updated_count = len(existing_campaigns)

    return {
        "scraped": len(clipping),
        "new": new_count,
        "updated": updated_count,
        "archived": archived_count,
        "snapshots": snapshot_count,
    }


@app.post("/api/scrape")
def scrape():
    """Full pipeline: scrape → filter → tag (new only) → upsert → summary."""
    try:
        return run_scrape_pipeline()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/signals")
def get_signals():
    """Detect market signals by comparing the two most recent snapshot dates."""
    try:
        db = get_client()
        return detect_signals(db)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/snapshots")
def get_all_snapshots(days: int = 14):
    """Return sparkline data for all campaigns (batch)."""
    try:
        db = get_client()
        return get_all_sparklines(db, days)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/snapshots/{campaign_id}")
def get_snapshots(campaign_id: str, days: int = 30):
    """Return budget trend data for a campaign."""
    try:
        db = get_client()
        return get_campaign_trend(db, campaign_id, days)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/campaigns")
def get_campaigns():
    """Return all campaigns sorted by price_per_1k_views descending."""
    try:
        db = get_client()
        result = (
            db.table("campaigns_clipping")
            .select("*")
            .order("price_per_1k_views", desc=True)
            .execute()
        )
        return result.data
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/analytics")
def get_analytics():
    """Top 5 categories by total budget."""
    try:
        db = get_client()
        result = (
            db.table("campaigns_clipping")
            .select("category,total_budget")
            .execute()
        )

        # Aggregate in Python
        totals: dict[str, dict] = {}
        for row in result.data:
            cat = row.get("category") or "Unknown"
            if cat not in totals:
                totals[cat] = {"category": cat, "campaign_count": 0, "total_budget": 0.0}
            totals[cat]["campaign_count"] += 1
            totals[cat]["total_budget"] += float(row.get("total_budget") or 0)

        top5 = sorted(totals.values(), key=lambda x: x["total_budget"], reverse=True)[:5]
        return top5
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.patch("/api/campaigns/{campaign_id}")
def update_campaign(campaign_id: str, body: CampaignUpdate):
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        return {"ok": True}
    db = get_client()
    try:
        crud.update_campaign(db, campaign_id, fields)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    return {"ok": True}


@app.get("/api/accounts")
def list_accounts():
    db = get_client()
    return crud.get_accounts(db)


@app.post("/api/accounts")
def create_account(body: AccountCreate):
    db = get_client()
    return crud.create_account(db, body.niche_name, body.platform)


@app.get("/api/poll")
def poll():
    """Lightweight check: fetch /discover and return whether new or ended campaigns exist."""
    try:
        from backend.scraper.fetch import fetch_campaign_ids
        live_ids = fetch_campaign_ids()
        db = get_client()
        existing_ids = get_existing_ids(db)
        new_ids = live_ids - existing_ids
        ended_ids = existing_ids - live_ids

        log.info(f"Poll: {len(live_ids)} live, {len(existing_ids)} in DB, {len(new_ids)} new, {len(ended_ids)} ended")
        if new_ids:
            log.info(f"Poll detected {len(new_ids)} new campaigns: {list(new_ids)}")

        # Archive ended campaigns immediately
        archived_count = 0
        if ended_ids:
            log.info(f"Archiving {len(ended_ids)} ended campaigns")
            archived_count = archive_removed_campaigns(db, live_ids)

        return {
            "has_new": len(new_ids) > 0,
            "new_count": len(new_ids),
            "archived": archived_count,
        }
    except Exception as exc:
        log.error(f"Poll endpoint failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/submissions")
def create_submission(body: SubmissionCreate):
    db = get_client()
    # Look up campaign price to compute estimated_payout
    campaign = db.table("campaigns_clipping").select("price_per_1k_views").eq("id", body.campaign_id).execute()
    if not campaign.data:
        raise HTTPException(status_code=404, detail="Campaign not found")
    price_per_k = float(campaign.data[0].get("price_per_1k_views") or 0)
    estimated_payout = round((body.views_count / 1000) * price_per_k, 2)
    data = body.model_dump()
    data["estimated_payout"] = estimated_payout
    return crud.create_submission(db, data)


@app.get("/api/submissions/{campaign_id}")
def get_submissions(campaign_id: str):
    db = get_client()
    return crud.get_submissions_for_campaign(db, campaign_id)


@app.patch("/api/submissions/{submission_id}")
def update_submission(submission_id: str, body: SubmissionUpdate):
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        return {"ok": True}
    db = get_client()
    try:
        return crud.update_submission(db, submission_id, fields)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.delete("/api/submissions/{submission_id}")
def delete_submission(submission_id: str):
    db = get_client()
    crud.delete_submission(db, submission_id)
    return {"ok": True}


# ── Strategy Agent ─────────────────────────────────────────────────────────


class StrategyChatRequest(BaseModel):
    conversation_id: str
    message: str


class StrategyConversationCreate(BaseModel):
    title: str = "New chat"


class UserProfileUpdate(BaseModel):
    content_hours_per_week: Optional[int] = None
    monthly_earnings_goal: Optional[float] = None
    preferred_platforms: Optional[list[str]] = None
    content_style: Optional[str] = None
    notes: Optional[str] = None
    display_name: Optional[str] = None
    experience_level: Optional[str] = None
    has_existing_accounts: Optional[bool] = None
    existing_account_details: Optional[str] = None
    editing_tools: Optional[list[str]] = None
    content_goal: Optional[str] = None
    content_interests: Optional[list[str]] = None
    onboarding_complete: Optional[bool] = None
    onboarding_answers_json: Optional[dict] = None


class OnboardingAnswers(BaseModel):
    answers: dict


@app.get("/api/agent/conversations")
def list_strategy_conversations():
    """List all strategy conversations, most recent first."""
    db = get_client()
    return crud_strategy.list_conversations(db)


@app.post("/api/agent/conversations")
def create_strategy_conversation(body: StrategyConversationCreate):
    """Create a new strategy conversation."""
    db = get_client()
    return crud_strategy.create_conversation(db, title=body.title)


@app.get("/api/agent/conversations/{conversation_id}")
def get_strategy_conversation(conversation_id: str):
    """Get a conversation and its messages."""
    db = get_client()
    try:
        conv = crud_strategy.get_conversation(db, conversation_id)
        messages = crud_strategy.get_messages(db, conversation_id)
        return {"conversation": conv, "messages": messages}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.delete("/api/agent/conversations/{conversation_id}")
def delete_strategy_conversation(conversation_id: str):
    """Delete a conversation and its messages."""
    db = get_client()
    crud_strategy.delete_conversation(db, conversation_id)
    return {"ok": True}


@app.post("/api/agent/chat")
def agent_chat(body: StrategyChatRequest):
    """Send a message in a strategy conversation and get a response."""
    try:
        db = get_client()

        # Save user message
        crud_strategy.create_message(db, body.conversation_id, "user", body.message)

        # Load full conversation history
        db_messages = crud_strategy.get_messages(db, body.conversation_id)
        messages = [{"role": m["role"], "content": m["content"]} for m in db_messages]

        # Auto-title on first user message
        user_msgs = [m for m in db_messages if m["role"] == "user"]
        if len(user_msgs) == 1:
            title = body.message[:80].strip()
            crud_strategy.update_conversation(db, body.conversation_id, {"title": title})

        # Run agent
        result = agent.run_agent(messages, db)

        # Save assistant response
        crud_strategy.create_message(db, body.conversation_id, "assistant", result["response"])

        return {**result, "conversation_id": body.conversation_id}
    except Exception as exc:
        log.error(f"[StrategyAgent] Chat failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/agent/onboarding-complete")
def complete_onboarding(body: OnboardingAnswers):
    """Process onboarding answers, update profile, generate starter plan."""
    try:
        db = get_client()
        answers = body.answers

        # Parse answers into profile fields
        profile_update = {
            "display_name": agent.extract_name(answers.get("q1_name", "")),
            "has_existing_accounts": any(
                kw in (answers.get("q2_has_accounts") or "").lower()
                for kw in ["yes", "i have", "i do"]
            ),
            "existing_account_details": answers.get("q2_has_accounts"),
            "editing_tools": agent.parse_tools(answers.get("q3_tools", "")),
            "content_hours_per_week": agent.parse_hours(answers.get("q4_hours", "")),
            "content_goal": agent.parse_goal(answers.get("q5_goal", "")),
            "content_interests": agent.parse_interests(answers.get("q6_interests", "")),
            "notes": answers.get("q7_other", ""),
            "onboarding_complete": True,
            "onboarding_answers_json": answers,
            "experience_level": agent.infer_experience_level(answers),
        }

        # Upsert profile
        existing = db.table("user_profile").select("id").limit(1).execute()
        if existing.data:
            db.table("user_profile").update(profile_update).eq("id", existing.data[0]["id"]).execute()
        else:
            db.table("user_profile").insert(profile_update).execute()

        # Fetch market data for the plan
        market_overview = agent.get_market_overview(db)
        niche_analysis = agent.get_niche_analysis(db)
        top_campaigns = agent.get_top_campaigns(db, limit=20)

        # Generate starter plan
        plan_text = agent.generate_starter_plan(
            answers, profile_update, market_overview, niche_analysis, top_campaigns
        )

        return {"plan": plan_text, "profile": profile_update}
    except Exception as exc:
        log.error(f"[Onboarding] Failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/profile")
def get_profile():
    """Return the single user profile row or empty dict."""
    db = get_client()
    result = db.table("user_profile").select("*").limit(1).execute()
    return result.data[0] if result.data else {}


@app.put("/api/profile")
def update_profile(body: UserProfileUpdate):
    """Upsert the single user profile row."""
    db = get_client()
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        return {"ok": True}

    # Check if profile exists
    existing = db.table("user_profile").select("id").limit(1).execute()
    if existing.data:
        db.table("user_profile").update(fields).eq("id", existing.data[0]["id"]).execute()
    else:
        db.table("user_profile").insert(fields).execute()

    return {"ok": True}


# ── Optic B-Roll Engine ───────────────────────────────────────────────────


class ClipPlanCreate(BaseModel):
    campaign_id: str
    caption_text: str
    niche_style: str = "business_clean"
    style_prompt: str | None = None
    image_model: str = "standard"
    optic_plan_json: dict | None = None


class ClipPlanUpdate(BaseModel):
    status: Literal["draft", "analyzing", "reviewed", "generating", "complete", "error"] | None = None
    optic_plan_json: dict | None = None
    generated_assets_json: dict | None = None
    production_plan_json: dict | None = None


class AnalyzeRequest(BaseModel):
    caption_text: str
    niche_style: str = "business_clean"
    custom_style_prompt: str | None = None

    @field_validator("caption_text")
    @classmethod
    def validate_caption_text(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Caption text cannot be empty")
        if len(v) > 50000:
            raise ValueError("Caption text must be 50,000 characters or less")
        return v

    @field_validator("niche_style")
    @classmethod
    def validate_niche_style(cls, v: str) -> str:
        if v not in STYLE_PRESETS:
            raise ValueError(f"Invalid niche_style. Must be one of: {list(STYLE_PRESETS.keys())}")
        return v


@app.post("/api/generate/analyze")
def generate_analyze(body: AnalyzeRequest):
    """Analyze captions and produce a b-roll generation plan."""
    try:
        result = analyze_captions(
            caption_text=body.caption_text,
            niche_style=body.niche_style,
            custom_style_prompt=body.custom_style_prompt,
        )
        if "error" in result:
            raise HTTPException(status_code=502, detail=result["error"])
        return result
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/generate/styles")
def get_style_presets():
    """Return all available niche style presets."""
    return STYLE_PRESETS


# ── Clip Plans ─────────────────────────────────────────────────────────────


@app.post("/api/clip-plans")
def create_clip_plan(body: ClipPlanCreate):
    db = get_client()
    data = body.model_dump(exclude_unset=True)
    return crud.create_clip_plan(db, data)


@app.get("/api/clip-plans/{campaign_id}")
def get_clip_plans(campaign_id: str):
    db = get_client()
    return crud.get_clip_plans_for_campaign(db, campaign_id)


@app.patch("/api/clip-plans/{plan_id}")
def update_clip_plan(plan_id: str, body: ClipPlanUpdate):
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        return {"ok": True}
    db = get_client()
    try:
        return crud.update_clip_plan(db, plan_id, fields)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


# ── Image Generation ───────────────────────────────────────────────────────


class ImageGenRequest(BaseModel):
    prompt: str
    tier: Literal["quick", "standard", "max"] = "standard"
    clip_plan_asset_id: str | None = None

    @field_validator("prompt")
    @classmethod
    def validate_prompt(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Prompt cannot be empty")
        if len(v) > 10000:
            raise ValueError("Prompt must be 10,000 characters or less")
        return v


@app.post("/api/generate/image")
def generate_image_route(body: ImageGenRequest):
    """Generate a b-roll image via Wavespeed API."""
    result = generate_image(body.prompt, body.tier)
    if "error" in result:
        raise HTTPException(status_code=502, detail=result["error"])
    # If asset_id provided, update the clip_plan_assets row
    if body.clip_plan_asset_id:
        db = get_client()
        try:
            crud.update_clip_plan_asset(db, body.clip_plan_asset_id, {
                "download_url": result["image_url"],
                "generation_status": "complete",
            })
        except ValueError:
            log.warning(f"Asset {body.clip_plan_asset_id} not found for update")
    return result


@app.get("/api/generate/image/tiers")
def get_image_tiers():
    """Return available image generation tiers."""
    return {
        tier: {"label": config["label"], "timeout": config["timeout"]}
        for tier, config in MODEL_TIERS.items()
    }


# ── Static file mounts for renders and uploads ────────────────────────────

app.mount("/api/renders", StaticFiles(directory=str(remotion_render.RENDERS_DIR)), name="renders")
app.mount("/api/uploads", StaticFiles(directory=str(remotion_render.UPLOADS_DIR)), name="uploads")


# ── Optic Agent Routes ────────────────────────────────────────────────────


class OpticStartRequest(BaseModel):
    campaign_id: str
    caption_text: str
    niche_style: str = "business_clean"
    custom_style_prompt: str | None = None

    @field_validator("caption_text")
    @classmethod
    def validate_caption_text(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Caption text cannot be empty")
        return v


class OpticChatRequest(BaseModel):
    conversation_id: str
    message: str
    image_urls: list[str] | None = None

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Message cannot be empty")
        return v


@app.post("/api/optic/start")
def optic_start(body: OpticStartRequest):
    """Create a clip plan + conversation, run initial analysis, and return the session."""
    db = get_client()
    try:
        # Analyze captions first
        analysis = analyze_captions(
            caption_text=body.caption_text,
            niche_style=body.niche_style,
            custom_style_prompt=body.custom_style_prompt,
        )
        if "error" in analysis:
            raise HTTPException(status_code=502, detail=analysis["error"])

        # Create clip plan
        plan = crud.create_clip_plan(db, {
            "campaign_id": body.campaign_id,
            "caption_text": body.caption_text,
            "niche_style": body.niche_style,
            "style_prompt": body.custom_style_prompt,
            "optic_plan_json": analysis.get("optic_plan"),
            "status": "reviewed",
        })

        # Start agent session
        result = optic_agent.start_session(
            clip_plan_id=plan["id"],
            campaign_id=body.campaign_id,
            db_client=db,
        )
        return result
    except HTTPException:
        raise
    except Exception as exc:
        log.error(f"[Optic] Start failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/optic/chat")
def optic_chat(body: OpticChatRequest):
    """Send a user message to the Optic agent and get a response."""
    db = get_client()
    try:
        result = optic_agent.process_chat(
            conversation_id=body.conversation_id,
            user_message=body.message,
            image_urls=body.image_urls,
            db_client=db,
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        log.error(f"[Optic] Chat failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/optic/conversations/{campaign_id}")
def optic_conversations(campaign_id: str):
    """List all Optic conversations for a campaign."""
    db = get_client()
    return crud_optic.get_conversations_for_campaign(db, campaign_id)


@app.get("/api/optic/conversation/{conversation_id}")
def optic_conversation(conversation_id: str):
    """Load full conversation state + messages for session resumption."""
    db = get_client()
    try:
        conv = crud_optic.get_conversation(db, conversation_id)
        messages = crud_optic.get_messages(db, conversation_id, limit=50)
        plan = crud.get_clip_plan(db, conv["clip_plan_id"])
        return {
            "conversation": conv,
            "messages": messages,
            "plan": plan.get("optic_plan_json"),
        }
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/optic/render-status/{asset_id}")
def optic_render_status(asset_id: str):
    """Poll render/generation status for a specific asset."""
    db = get_client()
    try:
        assets = db.table("clip_plan_assets").select("*").eq("id", asset_id).execute()
        if not assets.data:
            raise HTTPException(status_code=404, detail="Asset not found")
        return assets.data[0]
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/optic/export/{clip_plan_id}")
def optic_export(clip_plan_id: str):
    """Re-render all approved segments at full quality."""
    db = get_client()
    try:
        plan = crud.get_clip_plan(db, clip_plan_id)
        assets = crud.get_assets_for_clip_plan(db, clip_plan_id)

        segments = (plan.get("optic_plan_json") or {}).get("segments", [])
        approved = [s for s in segments if s.get("status") == "approved"]

        if not approved:
            raise HTTPException(status_code=400, detail="No approved segments to export")

        results = []
        for seg in approved:
            sid = seg["segment_id"]
            asset = next((a for a in assets if a.get("segment_id") == sid), None)
            if not asset:
                results.append({"segment_id": sid, "error": "No asset found"})
                continue

            if asset.get("asset_type") == "remotion" and asset.get("component_code"):
                render_result = remotion_render.render_custom_code(
                    code=asset["component_code"],
                    output_filename=f"export_{clip_plan_id[:8]}_{sid}.webm",
                )
                results.append({"segment_id": sid, **render_result})
            elif asset.get("download_url"):
                results.append({
                    "segment_id": sid,
                    "download_url": asset["download_url"],
                    "type": "image",
                })
            else:
                results.append({"segment_id": sid, "error": "No renderable content"})

        return {"exports": results, "count": len(results)}
    except HTTPException:
        raise
    except Exception as exc:
        log.error(f"[Optic] Export failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/optic/upload")
async def optic_upload(file: UploadFile = File(...)):
    """Upload an image asset for use in Optic compositions."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed")

    contents = await file.read()
    if len(contents) > 10 * 1024 * 1024:  # 10MB limit
        raise HTTPException(status_code=400, detail="File too large (max 10MB)")

    result = remotion_render.save_upload(contents, file.filename or "upload.png")
    return result
