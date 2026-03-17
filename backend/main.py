import logging
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)

from backend.scraper.fetch import fetch_raw_campaigns, clean_campaigns, enrich_with_resources
from backend.router.filter import filter_clipping, extract_resource_links
from backend.router.tagger import tag_sub_niche
from backend.database import get_client
from backend.database import crud
from backend.database.crud import get_existing_ids, get_existing_sub_niches, get_existing_user_fields, upsert_new_campaigns, upsert_existing_campaigns, archive_removed_campaigns


class CampaignUpdate(BaseModel):
    internal_status: str | None = None
    assigned_account_id: str | None = None


class AccountCreate(BaseModel):
    niche_name: str
    platform: str

app = FastAPI(title="CampaignRadar API")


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


@app.post("/api/scrape")
def scrape():
    """Full pipeline: scrape → filter → tag (new only) → upsert → summary."""
    try:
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

        new_count = len(new_campaigns)
        updated_count = len(existing_campaigns)

        return {
            "scraped": len(clipping),
            "new": new_count,
            "updated": updated_count,
            "archived": archived_count,
        }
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
    """Lightweight check: fetch /discover and return whether new clipping campaigns exist."""
    try:
        from backend.scraper.fetch import fetch_campaign_ids
        live_ids = fetch_campaign_ids()
        db = get_client()
        existing_ids = get_existing_ids(db)
        new_ids = live_ids - existing_ids

        # Enhanced logging for poll detection
        log.info(f"Poll: {len(live_ids)} live, {len(existing_ids)} in DB, {len(new_ids)} new")
        if new_ids:
            log.info(f"Poll detected {len(new_ids)} new campaigns: {list(new_ids)}")

        return {"has_new": len(new_ids) > 0, "new_count": len(new_ids)}
    except Exception as exc:
        log.error(f"Poll endpoint failed: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


# Mount frontend AFTER all API routes (order matters)
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
