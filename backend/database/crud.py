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
        "thumbnail_url": c.get("thumbnail"),
        "scraped_at": datetime.now(timezone.utc).isoformat(),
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
