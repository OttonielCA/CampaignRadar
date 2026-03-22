"""Budget Intelligence — snapshot persistence and market signal detection."""

from collections import Counter
from datetime import date, timedelta


def take_daily_snapshot(client) -> int:
    """Snapshot current budget state for all campaigns. Upserts by (campaign_id, snapshot_date)."""
    result = client.table("campaigns_clipping").select(
        "id,total_budget,budget_spent,progress_pct,price_per_1k_views"
    ).execute()

    if not result.data:
        return 0

    today = date.today().isoformat()
    rows = [
        {
            "campaign_id": c["id"],
            "snapshot_date": today,
            "total_budget": c.get("total_budget"),
            "budget_spent": c.get("budget_spent"),
            "progress_pct": c.get("progress_pct"),
            "price_per_1k_views": c.get("price_per_1k_views"),
        }
        for c in result.data
    ]

    client.table("budget_snapshots").upsert(
        rows, on_conflict="campaign_id,snapshot_date"
    ).execute()

    return len(rows)


def get_campaign_trend(client, campaign_id: str, days: int = 30) -> list[dict]:
    """Return time-series snapshots for a single campaign, ordered by date ASC."""
    since = (date.today() - timedelta(days=days)).isoformat()
    result = (
        client.table("budget_snapshots")
        .select("snapshot_date,total_budget,budget_spent,progress_pct,price_per_1k_views")
        .eq("campaign_id", campaign_id)
        .gte("snapshot_date", since)
        .order("snapshot_date", desc=False)
        .execute()
    )
    return [
        {
            "date": r["snapshot_date"],
            "total_budget": r["total_budget"],
            "budget_spent": r["budget_spent"],
            "progress_pct": r["progress_pct"],
            "price_per_1k_views": r["price_per_1k_views"],
        }
        for r in result.data
    ]


def get_all_sparklines(client, days: int = 14) -> dict[str, list[dict]]:
    """Fetch last N days of snapshots for ALL campaigns in a single query, grouped by campaign_id."""
    since = (date.today() - timedelta(days=days)).isoformat()
    result = (
        client.table("budget_snapshots")
        .select("campaign_id,snapshot_date,total_budget,budget_spent,progress_pct,price_per_1k_views")
        .gte("snapshot_date", since)
        .order("snapshot_date", desc=False)
        .execute()
    )
    grouped: dict[str, list[dict]] = {}
    for r in result.data:
        cid = r["campaign_id"]
        grouped.setdefault(cid, []).append({
            "date": r["snapshot_date"],
            "total_budget": r["total_budget"],
            "budget_spent": r["budget_spent"],
            "progress_pct": r["progress_pct"],
            "price_per_1k_views": r["price_per_1k_views"],
        })
    return grouped


def detect_signals(client) -> list[dict]:
    """Compare the two most recent snapshot dates and emit market signals."""
    # Get two most recent distinct dates
    dates_result = (
        client.table("budget_snapshots")
        .select("snapshot_date")
        .order("snapshot_date", desc=True)
        .limit(1)
        .execute()
    )
    if not dates_result.data:
        return []

    latest_date = dates_result.data[0]["snapshot_date"]

    prev_dates = (
        client.table("budget_snapshots")
        .select("snapshot_date")
        .lt("snapshot_date", latest_date)
        .order("snapshot_date", desc=True)
        .limit(1)
        .execute()
    )
    if not prev_dates.data:
        return []

    prev_date = prev_dates.data[0]["snapshot_date"]

    # Fetch snapshots for both dates
    latest_snaps = (
        client.table("budget_snapshots")
        .select("campaign_id,total_budget,budget_spent,progress_pct,price_per_1k_views")
        .eq("snapshot_date", latest_date)
        .execute()
    ).data

    prev_snaps = (
        client.table("budget_snapshots")
        .select("campaign_id,total_budget,budget_spent,progress_pct,price_per_1k_views")
        .eq("snapshot_date", prev_date)
        .execute()
    ).data

    prev_by_id = {s["campaign_id"]: s for s in prev_snaps}

    # Fetch campaign metadata for titles/thumbnails/categories
    campaign_ids = [s["campaign_id"] for s in latest_snaps]
    if not campaign_ids:
        return []

    meta_result = (
        client.table("campaigns_clipping")
        .select("id,title,thumbnail_url,category")
        .in_("id", campaign_ids)
        .execute()
    )
    meta_by_id = {m["id"]: m for m in meta_result.data}

    # Check for consistent campaigns (14+ total snapshots)
    count_result = (
        client.rpc("get_snapshot_counts", {}).execute()
        if False
        else None
    )
    # Simpler approach: query counts per campaign
    # We'll check consistency inline below

    signals: list[dict] = []

    for snap in latest_snaps:
        cid = snap["campaign_id"]
        prev = prev_by_id.get(cid)
        meta = meta_by_id.get(cid, {})
        base = {
            "campaign_id": cid,
            "campaign_title": meta.get("title"),
            "thumbnail_url": meta.get("thumbnail_url"),
            "category": meta.get("category"),
            "snapshot_date": latest_date,
        }

        if prev:
            # Refill: budget_spent decreased
            prev_spent = prev.get("budget_spent") or 0
            curr_spent = snap.get("budget_spent") or 0
            if curr_spent < prev_spent:
                signals.append({
                    **base,
                    "type": "refill",
                    "refill_amount": round(prev_spent - curr_spent, 2),
                    "previous_spent": round(prev_spent, 2),
                    "current_spent": round(curr_spent, 2),
                })

            # Price increase: >5%
            prev_price = prev.get("price_per_1k_views") or 0
            curr_price = snap.get("price_per_1k_views") or 0
            if prev_price > 0 and curr_price > prev_price:
                pct_change = ((curr_price - prev_price) / prev_price) * 100
                if pct_change > 5:
                    signals.append({
                        **base,
                        "type": "price_increase",
                        "previous_price": round(prev_price, 2),
                        "current_price": round(curr_price, 2),
                        "pct_change": round(pct_change, 1),
                    })

        # Exhaustion: progress >= 85%
        progress = snap.get("progress_pct") or 0
        if progress >= 85:
            signals.append({
                **base,
                "type": "exhaustion",
                "progress_pct": progress,
            })

    # Consistent: campaigns with 14+ snapshots (single batch query)
    all_snaps = (
        client.table("budget_snapshots")
        .select("campaign_id")
        .execute()
    )
    snap_counts = Counter(r["campaign_id"] for r in all_snaps.data)

    for cid, count in snap_counts.items():
        if count >= 14:
            meta = meta_by_id.get(cid, {})
            signals.append({
                "campaign_id": cid,
                "campaign_title": meta.get("title"),
                "thumbnail_url": meta.get("thumbnail_url"),
                "category": meta.get("category"),
                "snapshot_date": latest_date,
                "type": "consistent",
                "total_snapshots": count,
            })

    return signals
