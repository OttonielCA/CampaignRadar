"""Wavespeed AI image generation service — 3 model tiers for b-roll images."""

import logging
import time
import requests
from backend.config import WAVESPEED_API_KEY

log = logging.getLogger(__name__)

BASE_URL = "https://api.wavespeed.ai/api/v3"

MODEL_TIERS = {
    "quick": {
        "label": "Quick Draft",
        "endpoint": f"{BASE_URL}/wavespeed-ai/z-image/turbo",
        "params": {"size": "576*1024", "output_format": "png"},
        "timeout": 60,
    },
    "standard": {
        "label": "Standard",
        "endpoint": f"{BASE_URL}/google/nano-banana-2/text-to-image-fast",
        "params": {"aspect_ratio": "9:16", "resolution": "2k"},
        "timeout": 120,
    },
    "max": {
        "label": "Max Quality",
        "endpoint": f"{BASE_URL}/google/nano-banana-2/text-to-image",
        "params": {"aspect_ratio": "9:16", "resolution": "4k"},
        "timeout": 120,
    },
}

POLL_INTERVAL = 2  # seconds between status checks
MAX_POLLS = 60     # max polling attempts


def generate_image(prompt: str, tier: str = "standard") -> dict:
    """Generate an image via Wavespeed API.

    Returns {"image_url": str, "tier": str, "model": str} on success,
    or {"error": str} on failure.
    """
    if tier not in MODEL_TIERS:
        return {"error": f"Invalid tier '{tier}'. Must be one of: {list(MODEL_TIERS.keys())}"}

    if not prompt or not prompt.strip():
        return {"error": "Prompt cannot be empty"}

    if not WAVESPEED_API_KEY:
        return {"error": "WAVESPEED_API_KEY not configured"}

    tier_config = MODEL_TIERS[tier]
    headers = {
        "Authorization": f"Bearer {WAVESPEED_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {"prompt": prompt.strip(), **tier_config["params"]}
    timeout = tier_config["timeout"]

    try:
        log.info(f"[ImageGen] Requesting {tier_config['label']} image: {prompt[:80]}...")
        resp = requests.post(
            tier_config["endpoint"],
            headers=headers,
            json=payload,
            timeout=timeout,
        )
        resp.raise_for_status()
        data = resp.json()
    except requests.Timeout:
        return {"error": f"Wavespeed API timed out after {timeout}s"}
    except requests.RequestException as exc:
        return {"error": f"Wavespeed API request failed: {exc}"}

    # Handle synchronous response (outputs already present)
    if data.get("data", {}).get("outputs"):
        outputs = data["data"]["outputs"]
        log.info(f"[ImageGen] Got immediate result for {tier}")
        return {"image_url": outputs[0], "tier": tier, "model": tier_config["label"]}

    # Handle async response — poll for completion
    request_id = data.get("data", {}).get("id") or data.get("id")
    if not request_id:
        return {"error": f"Unexpected Wavespeed response: {data}"}

    log.info(f"[ImageGen] Async request {request_id}, polling...")
    status_url = f"{BASE_URL}/predictions/{request_id}/result"

    for attempt in range(MAX_POLLS):
        time.sleep(POLL_INTERVAL)
        try:
            status_resp = requests.get(status_url, headers=headers, timeout=30)
            status_resp.raise_for_status()
            status_data = status_resp.json()
        except requests.RequestException as exc:
            log.warning(f"[ImageGen] Poll attempt {attempt + 1} failed: {exc}")
            continue

        status = status_data.get("data", {}).get("status") or status_data.get("status")

        if status == "completed":
            outputs = status_data.get("data", {}).get("outputs") or status_data.get("outputs", [])
            if outputs:
                log.info(f"[ImageGen] Completed after {attempt + 1} polls")
                return {"image_url": outputs[0], "tier": tier, "model": tier_config["label"]}
            return {"error": "Wavespeed returned completed status but no outputs"}

        if status == "failed":
            error_msg = status_data.get("data", {}).get("error") or "Unknown error"
            return {"error": f"Wavespeed generation failed: {error_msg}"}

        log.debug(f"[ImageGen] Poll {attempt + 1}: status={status}")

    return {"error": f"Wavespeed generation timed out after {MAX_POLLS * POLL_INTERVAL}s of polling"}
