import re


def filter_clipping(campaigns: list[dict]) -> list[dict]:
    return [c for c in campaigns if c.get("campaignType") == "clipping"]


def extract_resource_links(description: str | None) -> list[str]:
    if not description:
        return []
    pattern = r'https?://(?:drive\.google\.com|docs\.google\.com|youtu\.be|youtube\.com)[^\s\]\)"]*'
    return re.findall(pattern, description)
