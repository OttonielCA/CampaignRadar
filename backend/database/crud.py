from datetime import datetime, timezone


def get_existing_ids(client) -> set[str]:
    result = client.table("campaigns_clipping").select("id").execute()
    return {row["id"] for row in result.data}


def get_existing_sub_niches(client) -> dict[str, str | None]:
    """Return {campaign_id: sub_niche} for all existing campaigns."""
    result = client.table("campaigns_clipping").select("id,sub_niche").execute()
    return {row["id"]: row.get("sub_niche") for row in result.data}


def get_existing_user_fields(client) -> dict[str, dict]:
    """Return {campaign_id: {internal_status, assigned_account_id}} for all existing campaigns."""
    result = client.table("campaigns_clipping").select("id,internal_status,assigned_account_id").execute()
    return {
        row["id"]: {
            "internal_status": row.get("internal_status"),
            "assigned_account_id": row.get("assigned_account_id"),
        }
        for row in result.data
    }


def _build_base_row(c: dict) -> dict:
    return {
        "id": c.get("id"),
        "title": c.get("title"),
        "brand": c.get("brand"),
        "category": c.get("category"),
        "social_platforms": c.get("socialPlatforms", []),
        "price_per_1k_views": c.get("pricePerView"),
        "total_budget": c.get("totalBudget"),
        "budget_spent": c.get("budgetSpent"),
        "progress_pct": c.get("progressPercentage"),
        "description": c.get("description"),
        "resource_links": c.get("resource_links", []),
        "resources_json": c.get("resources_json", []),
        "requirements": c.get("requirements", []),
        "thumbnail_url": c.get("thumbnail"),
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "first_scraped_at": datetime.now(timezone.utc).isoformat(),
    }


def upsert_new_campaigns(client, campaigns: list[dict], user_fields_lookup: dict[str, dict] | None = None) -> int:
    if not campaigns:
        return 0
    if user_fields_lookup is None:
        user_fields_lookup = {}
    rows = []
    for c in campaigns:
        row = _build_base_row(c)
        row["sub_niche"] = c.get("sub_niche") or "Unknown"
        uf = user_fields_lookup.get(c.get("id"), {})
        row["internal_status"] = uf.get("internal_status") or "new"
        row["assigned_account_id"] = uf.get("assigned_account_id")
        rows.append(row)
    client.table("campaigns_clipping").upsert(rows, on_conflict="id").execute()
    return len(rows)


def upsert_existing_campaigns(client, campaigns: list[dict], sub_niche_lookup: dict[str, str | None] | None = None, user_fields_lookup: dict[str, dict] | None = None) -> int:
    if not campaigns:
        return 0
    if sub_niche_lookup is None:
        sub_niche_lookup = get_existing_sub_niches(client)
    if user_fields_lookup is None:
        user_fields_lookup = get_existing_user_fields(client)
    rows = []
    for c in campaigns:
        row = _build_base_row(c)
        row.pop("first_scraped_at", None)  # preserve original first_scraped_at
        row["sub_niche"] = sub_niche_lookup.get(c.get("id")) or "Unknown"
        uf = user_fields_lookup.get(c.get("id"), {})
        row["internal_status"] = uf.get("internal_status") or "new"
        row["assigned_account_id"] = uf.get("assigned_account_id")
        rows.append(row)
    client.table("campaigns_clipping").upsert(rows, on_conflict="id").execute()
    return len(rows)


def update_campaign(client, campaign_id: str, fields: dict) -> dict:
    result = client.table("campaigns_clipping").update(fields).eq("id", campaign_id).execute()
    if not result.data:
        raise ValueError(f"No campaign found with id {campaign_id}")
    return result.data[0]


def get_accounts(client) -> list[dict]:
    return client.table("accounts").select("*").execute().data


def create_account(client, niche_name: str, platform: str) -> dict:
    return client.table("accounts").insert({"niche_name": niche_name, "platform": platform}).execute().data[0]


def archive_removed_campaigns(client, live_ids: set[str]) -> int:
    """
    Archive campaigns that are no longer in the live set.
    Moves them from campaigns_clipping to campaigns_clipping_history.
    Returns the count of archived campaigns.
    """
    import logging
    log = logging.getLogger(__name__)

    # Get all current campaign IDs from main table
    result = client.table("campaigns_clipping").select("*").execute()
    existing_campaigns = result.data

    # Find campaigns that are no longer live
    removed_campaigns = [c for c in existing_campaigns if c["id"] not in live_ids]

    if not removed_campaigns:
        return 0

    # Log details about what's being archived
    for c in removed_campaigns:
        log.info(f"  Archiving: {c.get('title', 'Unknown')[:50]} | Category: {c.get('category')} | Progress: {c.get('progress_pct')}% | Budget: ${c.get('total_budget', 0):.2f}")

    # Copy to history table with archived_at timestamp
    history_rows = []
    for c in removed_campaigns:
        history_row = {**c}  # Copy all fields
        history_row["archived_at"] = datetime.now(timezone.utc).isoformat()
        history_row["removal_reason"] = "no_longer_on_contentrewards"
        history_rows.append(history_row)

    # Insert into history table
    client.table("campaigns_clipping_history").insert(history_rows).execute()

    # Delete from main table
    removed_ids = [c["id"] for c in removed_campaigns]
    for campaign_id in removed_ids:
        client.table("campaigns_clipping").delete().eq("id", campaign_id).execute()

    return len(removed_campaigns)


def get_archived_campaigns(client) -> list[dict]:
    """Return all archived campaigns sorted by archived_at descending."""
    result = (
        client.table("campaigns_clipping_history")
        .select("*")
        .order("archived_at", desc=True)
        .execute()
    )
    return result.data


# ── Submission CRUD ──────────────────────────────────────────────

def create_submission(client, data: dict) -> dict:
    result = client.table("submissions").insert(data).execute()
    return result.data[0]


def get_submissions_for_campaign(client, campaign_id: str) -> list[dict]:
    result = (
        client.table("submissions")
        .select("*")
        .eq("campaign_id", campaign_id)
        .order("submitted_at", desc=True)
        .execute()
    )
    return result.data


def update_submission(client, submission_id: str, fields: dict) -> dict:
    fields["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = (
        client.table("submissions")
        .update(fields)
        .eq("id", submission_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No submission found with id {submission_id}")
    return result.data[0]


def delete_submission(client, submission_id: str) -> None:
    client.table("submissions").delete().eq("id", submission_id).execute()


# ── Clip Plan CRUD ──────────────────────────────────────────────

def create_clip_plan(client, data: dict) -> dict:
    result = client.table("clip_plans").insert(data).execute()
    return result.data[0]


def get_clip_plans_for_campaign(client, campaign_id: str) -> list[dict]:
    result = (
        client.table("clip_plans")
        .select("*")
        .eq("campaign_id", campaign_id)
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


def get_clip_plan(client, plan_id: str) -> dict:
    result = (
        client.table("clip_plans")
        .select("*")
        .eq("id", plan_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No clip plan found with id {plan_id}")
    return result.data[0]


def update_clip_plan(client, plan_id: str, fields: dict) -> dict:
    fields["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = (
        client.table("clip_plans")
        .update(fields)
        .eq("id", plan_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No clip plan found with id {plan_id}")
    return result.data[0]


def create_clip_plan_asset(client, data: dict) -> dict:
    result = client.table("clip_plan_assets").insert(data).execute()
    return result.data[0]


def update_clip_plan_asset(client, asset_id: str, fields: dict) -> dict:
    result = (
        client.table("clip_plan_assets")
        .update(fields)
        .eq("id", asset_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No clip plan asset found with id {asset_id}")
    return result.data[0]


def get_assets_for_clip_plan(client, clip_plan_id: str) -> list[dict]:
    result = (
        client.table("clip_plan_assets")
        .select("*")
        .eq("clip_plan_id", clip_plan_id)
        .order("segment_id")
        .execute()
    )
    return result.data
