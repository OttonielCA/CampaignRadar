import re
import json
import time
import logging
import requests
from concurrent.futures import ThreadPoolExecutor, as_completed

log = logging.getLogger(__name__)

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

        # Detect RSC chunk references in description (e.g. "$34", "$a2")
        desc = c.get("description")
        if isinstance(desc, str) and re.match(r'^\$[0-9a-fA-F]{1,4}$', desc):
            c["description"] = None  # Will be resolved from per-campaign fetch

        # Keep stats sub-object intact (no transformation)
        cleaned.append(c)

    return cleaned


# ── Per-campaign detail fetching ─────────────────────────────────────────────

def _unescape_rsc_string(raw: str) -> str:
    """
    Unescape RSC/JSON string encoding. The staticDetails block in the HTML
    is double-JSON-encoded, so we need to unescape carefully.
    
    The data has one level of JSON string escaping on top of the actual content.
    Text fields inside it can have their own escape sequences (e.g., \\n for
    literal newlines in requirement text), which creates multi-level escapes
    like \\\\n in the raw HTML.
    
    Strategy: do a single-pass character-by-character unescape of one level.
    """
    result = []
    i = 0
    while i < len(raw):
        if raw[i] == '\\' and i + 1 < len(raw):
            next_ch = raw[i + 1]
            if next_ch == '"':
                result.append('"')
                i += 2
            elif next_ch == '\\':
                result.append('\\')
                i += 2
            elif next_ch == 'n':
                result.append('\n')
                i += 2
            elif next_ch == 't':
                result.append('\t')
                i += 2
            elif next_ch == '/':
                result.append('/')
                i += 2
            elif next_ch == 'r':
                result.append('\r')
                i += 2
            else:
                # Keep as-is (valid JSON escape like \uXXXX, or unknown)
                result.append(raw[i])
                i += 1
        else:
            result.append(raw[i])
            i += 1
    return ''.join(result)


def _brace_extract(text: str, start: int) -> str | None:
    """
    Starting at text[start] which must be '{' or '[', brace-count to find
    the matching close. Handles escaped characters (\\x) properly.
    Returns the substring including delimiters, or None if unbalanced.
    """
    open_ch = text[start]
    close_ch = '}' if open_ch == '{' else ']'
    depth = 0
    i = start
    in_string = False
    while i < len(text):
        ch = text[i]
        if ch == '\\' and not in_string:
            i += 2
            continue
        if ch == '\\' and in_string:
            i += 2  # skip escaped char inside string
            continue
        if ch == '"':
            in_string = not in_string
        elif not in_string:
            if ch == open_ch:
                depth += 1
            elif ch == close_ch:
                depth -= 1
                if depth == 0:
                    return text[start:i + 1]
        i += 1
    return None


def _resolve_rsc_chunks(html: str, obj: dict | list) -> dict | list:
    """
    Walk a parsed object and resolve any string values that look like RSC
    chunk references ($XX hex IDs) by finding the corresponding
    self.__next_f.push([1,"XX:TYYY,<text>"]) or two-part chunks in the HTML.
    """
    if isinstance(obj, dict):
        for key, val in obj.items():
            if isinstance(val, str) and re.match(r'^\$[0-9a-fA-F]{1,4}$', val):
                resolved = _resolve_single_rsc_ref(html, val)
                if resolved is not None:
                    obj[key] = resolved
            elif isinstance(val, (dict, list)):
                _resolve_rsc_chunks(html, val)
    elif isinstance(obj, list):
        for i, val in enumerate(obj):
            if isinstance(val, str) and re.match(r'^\$[0-9a-fA-F]{1,4}$', val):
                resolved = _resolve_single_rsc_ref(html, val)
                if resolved is not None:
                    obj[i] = resolved
            elif isinstance(val, (dict, list)):
                _resolve_rsc_chunks(html, val)
    return obj


def _resolve_single_rsc_ref(html: str, ref: str) -> str | None:
    """
    Resolve a single $XX RSC reference by finding its chunk in the HTML.
    
    RSC text chunks come in two patterns:
    Pattern 1 (inline): self.__next_f.push([1,"XX:TYYY,<actual text>"])
    Pattern 2 (split):  self.__next_f.push([1,"XX:TYYY,"])  (header)
                         self.__next_f.push([1,"<actual text>"])  (data, next tag)
    """
    hex_id = ref[1:]  # strip the "$"
    
    # Look for the chunk header: XX:T followed by hex size and comma
    # The pattern in the raw HTML looks like: self.__next_f.push([1,"XX:T
    header_marker = f'self.__next_f.push([1,"{hex_id}:T'
    idx = html.find(header_marker)
    if idx == -1:
        return None
    
    # Find the content after the comma in "XX:TYYY,"
    comma_start = html.index(',', idx + len(header_marker))
    
    # Check if the text is inline (content between comma and closing "]) )
    # Find the end of this push call
    push_end = html.find('"])', comma_start)
    if push_end == -1:
        return None
    
    inline_text = html[comma_start + 1:push_end]
    
    if inline_text.strip():
        # Pattern 1: text is inline after the comma
        return _unescape_rsc_string(inline_text)
    
    # Pattern 2: text is in the next self.__next_f.push call
    next_push_marker = 'self.__next_f.push([1,"'
    next_idx = html.find(next_push_marker, push_end)
    if next_idx == -1:
        return None
    
    content_start = next_idx + len(next_push_marker)
    content_end = html.find('"])', content_start)
    if content_end == -1:
        return None
    
    return _unescape_rsc_string(html[content_start:content_end])


def _get_static_details(campaign_id: str, session: requests.Session, html: str | None = None) -> dict:
    """
    Fetch /discover/{id} and extract the staticDetails block.
    The block lives inside a double-JSON-encoded RSC payload where keys appear
    as \\"staticDetails\\" in the raw HTML.
    
    Returns the parsed staticDetails dict with RSC $XX references resolved.
    """
    if html is None:
        resp = session.get(f"{DISCOVER_URL}/{campaign_id}", timeout=15)
        html = resp.text

    marker = '\\"staticDetails\\":'
    idx = html.find(marker)
    if idx == -1:
        return {}

    # Find the opening brace
    brace_pos = html.find('{', idx + len(marker))
    if brace_pos == -1:
        return {}

    # Brace-count extraction that properly handles escaped characters
    depth = 0
    end = -1
    i = brace_pos
    while i < len(html):
        ch = html[i]
        if ch == '\\' and i + 1 < len(html):
            # Skip the next character (it's escaped)
            i += 2
            continue
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                end = i
                break
        i += 1

    if end == -1:
        return {}

    raw_block = html[brace_pos:end + 1]
    unescaped = _unescape_rsc_string(raw_block)
    
    # Replace RSC undefined sentinel before parsing
    unescaped = unescaped.replace('"$undefined"', 'null')
    # Replace RSC special markers like "$Sreact.suspense"
    unescaped = re.sub(r'"\$S[^"]*"', 'null', unescaped)

    try:
        details = json.loads(unescaped)
    except json.JSONDecodeError as e:
        log.warning(f"Failed to parse staticDetails for {campaign_id}: {e}")
        return {}

    # Resolve any $XX RSC chunk references in the parsed object
    _resolve_rsc_chunks(html, details)
    
    return details


def _extract_jsonld_description(html: str) -> str | None:
    """
    Extract the campaign description from the schema.org Product JSON-LD
    embedded in a standard <script type="application/ld+json"> tag.
    This is plain JSON (not RSC-escaped), so no unescaping is needed.
    """
    marker = '{"@context":"https://schema.org","@type":"Product"'
    idx = html.find(marker)
    if idx == -1:
        return None

    # Simple brace-count (plain JSON, no escape handling needed)
    depth = 0
    end = -1
    for i in range(idx, len(html)):
        ch = html[i]
        if ch == '{':
            depth += 1
        elif ch == '}':
            depth -= 1
            if depth == 0:
                end = i
                break

    if end == -1:
        return None

    raw = html[idx:end + 1]

    try:
        product = json.loads(raw)
        desc = product.get("description")
        if desc and isinstance(desc, str) and len(desc) > 5:
            return desc.strip()
    except json.JSONDecodeError:
        pass

    return None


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


def _static_resources_full(static_details: dict) -> list[dict]:
    """Extract full resource objects {label, url, platform} from staticDetails."""
    resources = []
    for r in static_details.get('resources', []):
        url = _normalize_url(r.get('url', ''))
        if url:
            resources.append({
                'label': r.get('label', ''),
                'url': url,
                'platform': r.get('platform', 'other'),
            })
    return resources


def _static_requirements(static_details: dict) -> list[dict]:
    """Extract requirements from staticDetails. Each has {text, platform, isMandatory}."""
    reqs = []
    for r in static_details.get('requirements', []):
        text = r.get('text', '')
        if isinstance(text, str) and text.strip():
            reqs.append({
                'text': text.strip(),
                'platform': r.get('platform', ''),
                'is_mandatory': r.get('isMandatory', False),
            })
    return reqs


def fetch_campaign_ids() -> set[str]:
    """Single HTTP request to /discover. Returns IDs of all clipping campaigns."""
    raw, _ = fetch_raw_campaigns()
    return {c["id"] for c in raw if c.get("campaignType") == "clipping" and c.get("id")}


def enrich_with_resources(campaigns: list[dict]) -> list[dict]:
    """
    For each campaign, fetch /discover/{id} in parallel (5 workers) to get:
    - staticDetails.resources[] → '_static_resource_urls' (URL strings) 
                                 + '_static_resources_json' (full objects)
    - staticDetails.requirements[] → '_requirements'
    - JSON-LD Product description → '_jsonld_description'
    100ms sleep per request to be polite.
    """
    session = _make_session()

    def _fetch_one(c: dict) -> dict:
        try:
            resp = session.get(f"{DISCOVER_URL}/{c['id']}", timeout=15)
            html = resp.text
            
            details = _get_static_details(c['id'], session, html=html)
            urls = _static_resource_urls(details)
            resources_json = _static_resources_full(details)
            requirements = _static_requirements(details)
            jsonld_desc = _extract_jsonld_description(html)
            
            time.sleep(0.1)
        except Exception as e:
            log.warning(f"Failed to enrich campaign {c.get('id')}: {e}")
            urls = []
            resources_json = []
            requirements = []
            jsonld_desc = None
        
        return {
            **c,
            '_static_resource_urls': urls,
            '_static_resources_json': resources_json,
            '_requirements': requirements,
            '_jsonld_description': jsonld_desc,
        }

    results = {}
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures = {pool.submit(_fetch_one, c): c['id'] for c in campaigns}
        for future in as_completed(futures):
            r = future.result()
            results[r['id']] = r

    # Preserve original order
    return [results[c['id']] for c in campaigns]
