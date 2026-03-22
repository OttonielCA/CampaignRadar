"""Optic B-Roll Engine — Caption parsing + LLM segmentation + generation plan."""

import json
import re
from openai import OpenAI
from backend.config import OPTIC_LLM_API_KEY

_client = OpenAI(
    api_key=OPTIC_LLM_API_KEY,
    base_url="https://openrouter.ai/api/v1",
)

# ── Style Presets ──────────────────────────────────────────────────────────

STYLE_PRESETS: dict[str, dict] = {
    "business_clean": {
        "label": "Business / Corporate",
        "colors": ["#1a1a2e", "#16213e", "#0f3460", "#e94560"],
        "fonts": ["Inter", "Space Grotesk"],
        "animation_style": "smooth_fade",
        "image_style": "corporate, professional, clean, minimalist",
    },
    "beauty_soft": {
        "label": "Beauty / Skincare",
        "colors": ["#fdf2f8", "#fbcfe8", "#f9a8d4", "#ec4899"],
        "fonts": ["Playfair Display", "Lora"],
        "animation_style": "gentle_float",
        "image_style": "soft, elegant, pastel, beauty, luxurious",
    },
    "tech_dark": {
        "label": "Tech / SaaS",
        "colors": ["#0d1117", "#161b22", "#30363d", "#58a6ff"],
        "fonts": ["JetBrains Mono", "Inter"],
        "animation_style": "glitch_slide",
        "image_style": "futuristic, dark, neon accents, tech, digital",
    },
    "fitness_bold": {
        "label": "Fitness / Health",
        "colors": ["#1a1a1a", "#ff6b35", "#f7c948", "#ffffff"],
        "fonts": ["Oswald", "Roboto Condensed"],
        "animation_style": "slam",
        "image_style": "bold, energetic, dynamic, athletic, powerful",
    },
    "gaming_neon": {
        "label": "Gaming / Esports",
        "colors": ["#0a0a0a", "#7c3aed", "#06b6d4", "#22d3ee"],
        "fonts": ["Press Start 2P", "Exo 2"],
        "animation_style": "glitch_slide",
        "image_style": "neon, cyberpunk, gaming, vibrant, electric",
    },
    "food_warm": {
        "label": "Food / Cooking",
        "colors": ["#fefce8", "#f59e0b", "#d97706", "#92400e"],
        "fonts": ["Merriweather", "Nunito"],
        "animation_style": "gentle_float",
        "image_style": "warm, appetizing, rustic, cozy, natural lighting",
    },
    "finance_trust": {
        "label": "Finance / Crypto",
        "colors": ["#0f172a", "#1e3a5f", "#22c55e", "#f8fafc"],
        "fonts": ["IBM Plex Sans", "Space Mono"],
        "animation_style": "smooth_fade",
        "image_style": "trustworthy, clean, data-driven, professional, charts",
    },
    "lifestyle_vibrant": {
        "label": "Lifestyle / Travel",
        "colors": ["#ffffff", "#f472b6", "#8b5cf6", "#06b6d4"],
        "fonts": ["Poppins", "Dancing Script"],
        "animation_style": "slide_up",
        "image_style": "vibrant, colorful, lifestyle, travel, aspirational",
    },
    "education_clear": {
        "label": "Education / Courses",
        "colors": ["#f8fafc", "#3b82f6", "#1e40af", "#1e293b"],
        "fonts": ["Source Sans Pro", "Fira Code"],
        "animation_style": "typewriter",
        "image_style": "clean, educational, diagrams, whiteboard, clear",
    },
    "music_creative": {
        "label": "Music / Entertainment",
        "colors": ["#18181b", "#a855f7", "#ec4899", "#facc15"],
        "fonts": ["Bebas Neue", "Righteous"],
        "animation_style": "slam",
        "image_style": "creative, artistic, music, expressive, bold colors",
    },
}

# ── Caption Parsing ────────────────────────────────────────────────────────

_SRT_PATTERN = re.compile(
    r"(\d+)\s*\n"
    r"(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*\n"
    r"((?:.+\n?)+)",
    re.MULTILINE,
)


def _srt_ts_to_seconds(ts: str) -> float:
    ts = ts.replace(",", ".")
    h, m, rest = ts.split(":")
    return int(h) * 3600 + int(m) * 60 + float(rest)


def parse_captions(text: str) -> dict:
    """Parse SRT or plain text captions. Returns {has_timestamps, segments, full_text}."""
    text = text.strip()
    matches = _SRT_PATTERN.findall(text)

    if matches:
        segments = []
        for idx, start_ts, end_ts, content in matches:
            segments.append({
                "index": int(idx),
                "start": _srt_ts_to_seconds(start_ts),
                "end": _srt_ts_to_seconds(end_ts),
                "text": content.strip(),
            })
        full_text = " ".join(s["text"] for s in segments)
        return {"has_timestamps": True, "segments": segments, "full_text": full_text}

    # Plain text — split into sentences as rough segments
    sentences = re.split(r"(?<=[.!?])\s+", text)
    sentences = [s.strip() for s in sentences if s.strip()]
    return {"has_timestamps": False, "segments": sentences, "full_text": text}


# ── LLM Analysis ──────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """You are a B-Roll production planner for short-form video. Given caption text (with or without timestamps), break it into visual segments and decide what b-roll asset to create for each.

For each segment, output:
- segment_id: sequential number
- start_time / end_time: timestamps in seconds (estimate if not provided, assume ~3 words/sec)
- duration_seconds: end - start
- text: the caption text for this segment
- asset_type: either "remotion" (for text/data/stat graphics) or "image" (for scene/mood visuals)
- For "remotion" segments, include:
  - component: one of "KineticText", "StatCounter", "StepReveal", "DataChart", "AbstractBg", "BrandEndCard"
  - props: component-specific props (text, numbers, items, etc.)
- For "image" segments, include:
  - image_prompt: a detailed prompt for AI image generation

Respond with ONLY valid JSON — no markdown fences, no explanation. The JSON structure:
{
  "segments": [...],
  "total_duration": <number>,
  "segment_count": <number>
}"""


def analyze_captions(
    caption_text: str,
    niche_style: str = "business_clean",
    custom_style_prompt: str | None = None,
) -> dict:
    """Send captions to LLM for b-roll segmentation and generation plan."""
    parsed = parse_captions(caption_text)
    preset = STYLE_PRESETS.get(niche_style, STYLE_PRESETS["business_clean"])

    style_context = f"Visual style: {preset['label']}. {preset['image_style']}."
    if custom_style_prompt:
        style_context += f" Additional style notes: {custom_style_prompt}"

    user_msg = (
        f"Caption text:\n{caption_text}\n\n"
        f"Has timestamps: {parsed['has_timestamps']}\n"
        f"{style_context}\n\n"
        "Break this into b-roll segments and output the JSON plan."
    )

    try:
        response = _client.chat.completions.create(
            model="x-ai/grok-4.1-fast",
            messages=[
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_msg},
            ],
            max_tokens=4000,
            temperature=0.3,
        )
        raw = response.choices[0].message.content.strip()

        # Strip markdown fences if present
        if raw.startswith("```"):
            raw = re.sub(r"^```(?:json)?\s*\n?", "", raw)
            raw = re.sub(r"\n?```\s*$", "", raw)

        plan = json.loads(raw)
    except (json.JSONDecodeError, Exception) as exc:
        return {
            "error": f"LLM analysis failed: {exc}",
            "parsed": parsed,
        }

    return {
        "has_timestamps": parsed["has_timestamps"],
        "niche_style": niche_style,
        "style_preset": preset,
        "optic_plan": plan,
        "parsed_captions": parsed,
    }


# ── Image Prompt Builder ──────────────────────────────────────────────────

def build_image_prompt(
    segment_text: str,
    niche_style: str = "business_clean",
    custom_style_prompt: str | None = None,
) -> str:
    """Build a detailed image generation prompt from segment text + style preset."""
    preset = STYLE_PRESETS.get(niche_style, STYLE_PRESETS["business_clean"])
    prompt = (
        f"B-roll image for short-form video. "
        f"Scene context: {segment_text}. "
        f"Style: {preset['image_style']}. "
        f"Vertical 9:16 aspect ratio, cinematic, high quality, no text overlays."
    )
    if custom_style_prompt:
        prompt += f" {custom_style_prompt}"
    return prompt
