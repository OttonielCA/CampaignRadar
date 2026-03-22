import re
import json
import time
import requests
from concurrent.futures import ThreadPoolExecutor, as_completed

DISCOVER_URL = "https://contentrewards.com/discover"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/122.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def _make_session() -> requests.Session:
    s = requests.Session()
    s.headers.update(HEADERS)
    return s


def fetch_raw_campaigns() -> tuple[list[dict], dict]:
    resp = requests.get(DISCOVER_URL, headers=HEADERS, timeout=15)
    resp.raise_for_status()
    html = resp.text

    # Find all self.__next_f.push([1,"..."]) script blocks
    blocks = re.findall(r'self\.__next_f\.push\(\[1,"(.+?)"\]\)', html, re.DOTALL)

    # Find the block that contains initialData
    target_raw = None
    for block in blocks:
        if "initialData" in block:
            target_raw = block
            break

    if target_raw is None:
        raise ValueError("Could not find initialData block in page HTML")

    # Decode unicode escapes (the block is a JS string with \\uXXXX sequences)
    decoded = target_raw.encode("utf-8").decode("unicode_escape")

    # Locate "initialData" and brace-count to extract the JSON object
    start_key = decoded.find('"initialData"')
    if start_key == -1:
        raise ValueError("initialData key not found after decode")

    # Advance to the opening brace of the value
    brace_start = decoded.index("{", start_key)
    depth = 0
    end = brace_start
    for i, ch in enumerate(decoded[brace_start:], start=brace_start):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i
                break

    raw_json = decoded[brace_start : end + 1]
    data = json.loads(raw_json)

    mix = data.get("featuredMixCampaigns", [])
    banners = data.get("bannerCampaigns", [])

    # Build campaigns from mix + banners (always pure dicts).
    # featuredCampaigns now contains RSC string references mixed with dicts,
    # so we skip it and deduplicate from the two clean sources instead.
    seen_ids = set()
    all_campaigns = []
    for c in mix + banners:
        if isinstance(c, dict) and "id" in c and c["id"] not in seen_ids:
            seen_ids.add(c["id"])
            all_campaigns.append(c)

    # Also grab any inline dicts from featuredCampaigns that aren't in mix/banners
    for c in data.get("featuredCampaigns", []):
        if isinstance(c, dict) and "id" in c and c["id"] not in seen_ids:
            seen_ids.add(c["id"])
            all_campaigns.append(c)

    mix_lookup = {
        c["id"]: c.get("socialPlatforms", [])
        for c in mix
        if isinstance(c, dict) and "id" in c
    }
    return all_campaigns, mix_lookup


def _parse_money(value) -> float:
    """Strip $$ prefix, commas, and cast to float."""
    if isinstance(value, (int, float)):
        return float(value)
    cleaned = str(value).replace("$$", "").replace("$", "").replace(",", "").strip()
    return float(cleaned) if cleaned else 0.0


def clean_campaigns(raw: list[dict], mix_lookup: dict = {}) -> list[dict]:
    cleaned = []
    for campaign in raw:
        c = dict(campaign)

        # Numeric money fields
        for field in ("totalBudget", "budgetSpent", "pricePerView"):
            if field in c:
                try:
                    c[field] = _parse_money(c[field])
                except (ValueError, TypeError):
                    c[field] = 0.0

        # Normalize category
        if "category" in c:
            try:
                c["category"] = str(c["category"]).strip().title()
            except Exception:
                pass

        # Resolve socialPlatforms: use list as-is, else look up in mix_lookup
        platforms = c.get("socialPlatforms")
        if isinstance(platforms, list):
            c["socialPlatforms"] = platforms
        else:
            c["socialPlatforms"] = mix_lookup.get(c.get("id"), [])

        # Fix $undefined RSC artifact
        if c.get("description") == "$undefined":
            c["description"] = None

        # Keep stats sub-object intact (no transformation)
        cleaned.append(c)

    return cleaned


# ── Per-campaign detail fetching ─────────────────────────────────────────────

def _get_static_details(campaign_id: str, session: requests.Session) -> dict:
    """
    Fetch /discover/{id} and extract the staticDetails block.
    The block lives inside a double-JSON-encoded RSC payload where keys appear
    as \\"staticDetails\\" in the raw HTML.
    """
    resp = session.get(f"{DISCOVER_URL}/{campaign_id}", timeout=15)
    html = resp.text

    marker = '\\"staticDetails\\":'
    idx = html.find(marker)
    if idx == -1:
        return {}

    start = html.index('{', idx + len(marker))
    depth = 0
    end = -1
    i = start
    while i < len(html):
        ch = html[i]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                end = i
                break
        elif ch == '\\' and i + 1 < len(html):
            i += 1  # skip escaped character
        i += 1

    if end == -1:
        return {}

    raw_block = html[start:end + 1]
    # Unescape one level of JSON string encoding
    unescaped = (
        raw_block
        .replace('\\"', '"')
        .replace('\\n', '\n')
        .replace('\\t', '\t')
        .replace('\\\\', '\\')
    )
    # Replace RSC undefined sentinel before parsing
    unescaped = unescaped.replace('"$undefined"', 'null')

    try:
        return json.loads(unescaped)
    except json.JSONDecodeError:
        return {}


def _normalize_url(url: str) -> str:
    url = url.strip()
    if url and not url.startswith(('http://', 'https://')):
        return 'https://' + url
    return url


def _static_resource_urls(static_details: dict) -> list[str]:
    """Extract and normalize URLs from staticDetails.resources[]."""
    urls = []
    for r in static_details.get('resources', []):
        url = _normalize_url(r.get('url', ''))
        if url:
            urls.append(url)
    return urls


def fetch_campaign_ids() -> set[str]:
    """Single HTTP request to /discover. Returns IDs of all clipping campaigns."""
    raw, _ = fetch_raw_campaigns()
    return {c["id"] for c in raw if c.get("campaignType") == "clipping" and c.get("id")}


def enrich_with_resources(campaigns: list[dict]) -> list[dict]:
    """
    For each campaign, fetch /discover/{id} in parallel (5 workers) to get
    staticDetails.resources[]. Stores result in campaign['_static_resource_urls'].
    100ms sleep per request to be polite.
    """
    session = _make_session()

    def _fetch_one(c: dict) -> dict:
        try:
            details = _get_static_details(c['id'], session)
            urls = _static_resource_urls(details)
            time.sleep(0.1)
        except Exception:
            urls = []
        return {**c, '_static_resource_urls': urls}

    results = {}
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures = {pool.submit(_fetch_one, c): c['id'] for c in campaigns}
        for future in as_completed(futures):
            r = future.result()
            results[r['id']] = r

    # Preserve original order
    return [results[c['id']] for c in campaigns]
