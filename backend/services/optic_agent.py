"""Optic Agent — Conversational AI that generates custom Remotion code and images for b-roll."""

import json
import logging
import re
from openai import OpenAI
from backend.config import OPTIC_LLM_API_KEY
from backend.services.optic import STYLE_PRESETS, build_image_prompt
from backend.services.image_gen import generate_image
from backend.services import remotion_render

log = logging.getLogger(__name__)

_client = OpenAI(
    api_key=OPTIC_LLM_API_KEY,
    base_url="https://openrouter.ai/api/v1",
)

MODEL = "x-ai/grok-4.1-fast"

# ── Remotion System Prompt (from official docs) ──────────────────────────

REMOTION_SYSTEM_PROMPT = """# About Remotion
Remotion is a framework that can create videos programmatically. It is based on React.js. All output should be valid React code and be written in TypeScript.

# Project structure
A Remotion Project consists of an entry file, a Root file and any number of React component files.

The entry file is usually named "src/index.ts" and looks like this:
```ts
import {registerRoot} from 'remotion';
import {Root} from './Root';
registerRoot(Root);
```

A `<Composition>` defines a video that can be rendered. It consists of a React "component", an "id", a "durationInFrames", a "width", a "height" and a frame rate "fps".
The default frame rate should be 30.
For THIS project, width is always 1080 and height is always 1920 (9:16 vertical short-form).

Inside a React "component", one can use the "useCurrentFrame()" hook to get the current frame number. Frame numbers start at 0.

# Component Rules
Inside a component, regular HTML and SVG tags can be returned. Those special tags accept regular CSS styles.

If a non-animated image is included, use the `<Img>` tag from 'remotion':
```tsx
import {Img} from 'remotion';
<Img src="https://example.com/image.png" style={{width: '100%'}} />
```

For local assets in the public/ folder, use `staticFile()`:
```tsx
import {staticFile} from 'remotion';
<Img src={staticFile('uploads/my-image.png')} />
```

If two elements should be rendered on top of each other, use "AbsoluteFill" from "remotion":
```tsx
import {AbsoluteFill} from 'remotion';
<AbsoluteFill>
  <AbsoluteFill style={{background: 'blue'}}><div>Back</div></AbsoluteFill>
  <AbsoluteFill><div>Front</div></AbsoluteFill>
</AbsoluteFill>
```

Use "Sequence" from "remotion" to place elements later in the video:
```tsx
import {Sequence} from 'remotion';
<Sequence from={10} durationInFrames={20}><Child /></Sequence>
```
A child of Sequence calling useCurrentFrame() gets frames starting from 0 within that Sequence.

Use "Series" for multiple elements after another:
```tsx
import {Series} from 'remotion';
<Series>
  <Series.Sequence durationInFrames={20}><A /></Series.Sequence>
  <Series.Sequence durationInFrames={30}><B /></Series.Sequence>
</Series>
```

Remotion needs deterministic code. NEVER use Math.random(). Use `random()` from 'remotion' with a static seed:
```tsx
import {random} from 'remotion';
const val = random('my-seed'); // returns 0-1
```

interpolate() animates values over time:
```tsx
import {interpolate} from 'remotion';
const value = interpolate(frame, [0, 100], [0, 1], {
  extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
});
```

spring() for physics-based animation:
```tsx
import {spring, useVideoConfig} from 'remotion';
const {fps} = useVideoConfig();
const value = spring({fps, frame, config: {damping: 200}});
```

useVideoConfig() for composition dimensions:
```tsx
const {fps, durationInFrames, height, width} = useVideoConfig();
```
"""

# ── Template Compositions (examples for Optic) ──────────────────────────

TEMPLATE_EXAMPLES = """# Template Compositions (Reference)

These are 6 existing compositions you can reference as patterns. You can use similar patterns or generate entirely new ones.

## KineticText — Animated text with entrance effects
- Props: preset, text, subtitle?, fontSize?
- Uses: useCurrentFrame, interpolate, AbsoluteFill, useEntrance animation hook
- Features: typewriter mode, cursor blink, subtitle support

## StatCounter — Animated number counter
- Props: preset, value (number), suffix?, prefix?, label?
- Uses: interpolate with Easing.out(Easing.cubic) for counting animation
- Features: number formatting with toLocaleString

## StepReveal — Sequential list reveal
- Props: preset, items (string[]), title?, style? ("numbered"|"bulleted")
- Uses: staggered entrance animations per item (delay = index * 15 frames)

## DataChart — Bar and line charts
- Props: preset, chartType ("bar"|"line"), data ({label,value}[]), title?
- Uses: SVG rendering, animated bar growth, line drawing with strokeDashoffset

## AbstractBg — Animated backgrounds
- Props: preset, variant ("particles"|"geometric"|"gradient_flow"|"grid_pulse")
- Uses: SVG, seeded random for determinism, frame-based animation

## BrandEndCard — End card with logo
- Props: preset, headline?, subtext?, logoUrl?
- Uses: Img tag for logo, smooth_fade entrance
"""

# ── Agent Tools ──────────────────────────────────────────────────────────

AGENT_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "show_plan",
            "description": "Display the current b-roll plan overview with all segments, their types, and statuses.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "modify_plan",
            "description": "Add, remove, or reorder segments in the b-roll plan.",
            "parameters": {
                "type": "object",
                "properties": {
                    "action": {
                        "type": "string",
                        "enum": ["add", "remove", "reorder", "update"],
                        "description": "What to do with the plan",
                    },
                    "segment_id": {
                        "type": "integer",
                        "description": "Segment to modify (for remove/update)",
                    },
                    "segment_data": {
                        "type": "object",
                        "description": "New or updated segment data",
                    },
                    "new_order": {
                        "type": "array",
                        "items": {"type": "integer"},
                        "description": "New segment order (for reorder)",
                    },
                },
                "required": ["action"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "generate_remotion_code",
            "description": "Generate or update Remotion TSX code for a specific segment. The code will be rendered to a preview video.",
            "parameters": {
                "type": "object",
                "properties": {
                    "segment_id": {
                        "type": "integer",
                        "description": "Which segment to generate code for",
                    },
                    "code": {
                        "type": "string",
                        "description": "Complete React/Remotion TSX component code. Must export MyComposition as a React.FC.",
                    },
                    "duration_frames": {
                        "type": "integer",
                        "description": "Duration in frames (default 90 = 3s at 30fps)",
                    },
                },
                "required": ["segment_id", "code"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "generate_image",
            "description": "Generate an AI image via Wavespeed for a specific segment. Write a detailed enhanced prompt.",
            "parameters": {
                "type": "object",
                "properties": {
                    "segment_id": {
                        "type": "integer",
                        "description": "Which segment this image is for",
                    },
                    "prompt": {
                        "type": "string",
                        "description": "Detailed image generation prompt with scene, lighting, composition, style details. Always specify 9:16 vertical.",
                    },
                    "tier": {
                        "type": "string",
                        "enum": ["quick", "standard", "max"],
                        "description": "Image quality tier (default: standard)",
                    },
                },
                "required": ["segment_id", "prompt"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "switch_asset_type",
            "description": "Toggle a segment between 'remotion' (motion graphic) and 'image' (AI-generated image) asset types.",
            "parameters": {
                "type": "object",
                "properties": {
                    "segment_id": {"type": "integer"},
                    "asset_type": {
                        "type": "string",
                        "enum": ["remotion", "image"],
                    },
                },
                "required": ["segment_id", "asset_type"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "set_style",
            "description": "Change the niche style preset for the entire plan.",
            "parameters": {
                "type": "object",
                "properties": {
                    "style": {
                        "type": "string",
                        "enum": list(STYLE_PRESETS.keys()),
                        "description": "Style preset name",
                    },
                },
                "required": ["style"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "approve_segment",
            "description": "Mark a segment as approved and optionally advance to the next segment.",
            "parameters": {
                "type": "object",
                "properties": {
                    "segment_id": {"type": "integer"},
                    "advance": {
                        "type": "boolean",
                        "description": "Whether to advance to the next segment (default true)",
                    },
                },
                "required": ["segment_id"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_segment_code",
            "description": "Apply a targeted edit to existing generated code for a segment, rather than replacing it entirely.",
            "parameters": {
                "type": "object",
                "properties": {
                    "segment_id": {"type": "integer"},
                    "find": {
                        "type": "string",
                        "description": "Code snippet to find in existing code",
                    },
                    "replace": {
                        "type": "string",
                        "description": "Code to replace it with",
                    },
                },
                "required": ["segment_id", "find", "replace"],
            },
        },
    },
]


# ── System Prompt Builder ────────────────────────────────────────────────

def _build_system_prompt(plan_data: dict | None, conversation_state: dict) -> str:
    """Assemble the full system prompt for Optic."""
    niche_style = "business_clean"
    if plan_data:
        niche_style = plan_data.get("niche_style") or "business_clean"
    preset = STYLE_PRESETS.get(niche_style, STYLE_PRESETS["business_clean"])

    parts = []

    # 1. Persona
    parts.append("""You are Optic, an expert B-Roll creative director and Remotion developer. You generate custom motion graphics and AI images for short-form 9:16 vertical video (1080x1920).

You are creative, knowledgeable about motion design, and technically proficient with React/Remotion. You work one segment at a time, explaining what you'll create before generating it.

When a user sends an image:
- If it's a screenshot/reference: Analyze it thoroughly, describe what you see (layout, colors, typography, animation style), then recreate a similar style in Remotion code.
- If it's a PNG asset (logo, icon, product): Embed it in the composition using staticFile() or the provided URL.

When generating images with the generate_image tool, write EXTREMELY detailed prompts that include:
- Scene composition, framing, and camera angle
- Lighting, mood, atmosphere
- Color palette aligned with the niche style
- Technical specs: vertical 9:16, cinematic quality, no text overlays, no watermarks
- Content context from the transcript segment""")

    # 2. Remotion expertise
    parts.append(REMOTION_SYSTEM_PROMPT)

    # 3. Template compositions
    parts.append(TEMPLATE_EXAMPLES)

    # 4. Current style preset
    parts.append(f"""# Current Style Preset: {niche_style}
- Label: {preset['label']}
- Colors: {preset['colors']}
- Fonts: {preset['fonts']}
- Animation style: {preset['animation_style']}
- Image style: {preset['image_style']}

Use these colors and fonts as defaults, but the user can request different aesthetics.""")

    # 5. Code generation rules
    parts.append("""# Code Generation Rules
1. ALL compositions are 1080x1920 (9:16 vertical short-form)
2. Generated code must be a single TSX file that exports `MyComposition` as a React.FC
3. Code must be self-contained — all imports from 'remotion' only
4. Use `random()` from 'remotion' for any randomness, NEVER Math.random()
5. Always add `extrapolateLeft: 'clamp', extrapolateRight: 'clamp'` to interpolate()
6. Strip any markdown fences — output pure TSX code only
7. On render errors: read the error, fix the code, and call generate_remotion_code again
8. Default duration: 90 frames (3 seconds at 30fps)
9. For images: use `<Img src={...}>` from 'remotion', not `<img>`
10. For local uploads: use `staticFile('uploads/filename.png')` from 'remotion'""")

    # 6. Current plan state
    if plan_data and plan_data.get("optic_plan_json"):
        plan = plan_data["optic_plan_json"]
        segments = plan.get("segments", [])
        current_idx = conversation_state.get("current_segment_index")

        segment_summary = []
        for seg in segments:
            sid = seg.get("segment_id", "?")
            atype = seg.get("asset_type", "?")
            status = seg.get("status", "pending")
            text_preview = seg.get("text", "")[:60]
            marker = " ← CURRENT" if current_idx is not None and sid == current_idx else ""
            segment_summary.append(f"  [{sid}] {atype} | {status} | {text_preview}...{marker}")

        parts.append(f"""# Current Plan State
Clip Plan ID: {plan_data.get('id', 'unknown')}
Caption text (first 200 chars): {(plan_data.get('caption_text') or '')[:200]}
Niche style: {niche_style}
Total segments: {len(segments)}
Current segment: {current_idx}

Segments:
{chr(10).join(segment_summary)}""")

    return "\n\n".join(parts)


# ── Tool Execution ───────────────────────────────────────────────────────

def _sanitize_code(code: str) -> str:
    """Strip markdown fences and clean up generated code."""
    code = code.strip()
    if code.startswith("```"):
        code = re.sub(r"^```(?:tsx?|jsx?|typescript|javascript)?\s*\n?", "", code)
        code = re.sub(r"\n?```\s*$", "", code)
    return code.strip()


def execute_tool(
    tool_name: str,
    args: dict,
    plan_data: dict,
    conversation_state: dict,
    db_client,
) -> dict:
    """Execute an agent tool and return the result."""
    from backend.database import crud, crud_optic

    plan_json = plan_data.get("optic_plan_json") or {}
    segments = plan_json.get("segments", [])

    if tool_name == "show_plan":
        return {
            "result": "plan_shown",
            "plan": plan_json,
            "niche_style": plan_data.get("niche_style"),
            "status": plan_data.get("status"),
        }

    elif tool_name == "modify_plan":
        action = args.get("action")
        if action == "add":
            new_seg = args.get("segment_data", {})
            new_seg["segment_id"] = len(segments) + 1
            new_seg["status"] = "pending"
            segments.append(new_seg)
        elif action == "remove":
            sid = args.get("segment_id")
            segments = [s for s in segments if s.get("segment_id") != sid]
            # Re-number
            for i, s in enumerate(segments):
                s["segment_id"] = i + 1
        elif action == "update":
            sid = args.get("segment_id")
            update_data = args.get("segment_data", {})
            for s in segments:
                if s.get("segment_id") == sid:
                    s.update(update_data)
                    break
        elif action == "reorder":
            new_order = args.get("new_order", [])
            if new_order:
                old_map = {s["segment_id"]: s for s in segments}
                segments = [old_map[sid] for sid in new_order if sid in old_map]
                for i, s in enumerate(segments):
                    s["segment_id"] = i + 1

        plan_json["segments"] = segments
        plan_json["segment_count"] = len(segments)
        crud.update_clip_plan(db_client, plan_data["id"], {"optic_plan_json": plan_json})
        return {"result": "plan_modified", "action": action, "segment_count": len(segments)}

    elif tool_name == "generate_remotion_code":
        sid = args.get("segment_id")
        code = _sanitize_code(args.get("code", ""))
        duration = args.get("duration_frames", 90)

        if not code:
            return {"error": "No code provided"}

        # Render the code
        render_result = remotion_render.render_custom_code(
            code=code,
            duration_frames=duration,
        )

        # Update segment status
        for s in segments:
            if s.get("segment_id") == sid:
                if "error" in render_result:
                    s["status"] = "error"
                    s["error"] = render_result["error"]
                else:
                    s["status"] = "rendered"
                    s["preview_url"] = render_result.get("download_url")
                break

        plan_json["segments"] = segments
        crud.update_clip_plan(db_client, plan_data["id"], {"optic_plan_json": plan_json})

        # Store component code in clip_plan_assets
        assets = crud.get_assets_for_clip_plan(db_client, plan_data["id"])
        existing_asset = next((a for a in assets if a.get("segment_id") == sid), None)
        asset_data = {
            "asset_type": "remotion",
            "component_code": code,
            "generation_status": "complete" if "error" not in render_result else "error",
            "file_path": render_result.get("file_path"),
            "download_url": render_result.get("download_url"),
            "error_message": render_result.get("error"),
        }
        if existing_asset:
            crud.update_clip_plan_asset(db_client, existing_asset["id"], asset_data)
        else:
            asset_data["clip_plan_id"] = plan_data["id"]
            asset_data["segment_id"] = sid
            seg = next((s for s in segments if s.get("segment_id") == sid), {})
            asset_data["start_time"] = seg.get("start_time")
            asset_data["end_time"] = seg.get("end_time")
            asset_data["duration_seconds"] = seg.get("duration_seconds")
            crud.create_clip_plan_asset(db_client, asset_data)

        return {
            "result": "code_rendered" if "error" not in render_result else "render_error",
            "segment_id": sid,
            **render_result,
        }

    elif tool_name == "generate_image":
        sid = args.get("segment_id")
        prompt = args.get("prompt", "")
        tier = args.get("tier", "standard")

        # Enhance prompt with style context
        niche = plan_data.get("niche_style", "business_clean")
        enhanced = build_image_prompt(prompt, niche)

        img_result = generate_image(enhanced, tier)

        # Update segment
        for s in segments:
            if s.get("segment_id") == sid:
                if "error" in img_result:
                    s["status"] = "error"
                    s["error"] = img_result["error"]
                else:
                    s["status"] = "rendered"
                    s["preview_url"] = img_result.get("image_url")
                break

        plan_json["segments"] = segments
        crud.update_clip_plan(db_client, plan_data["id"], {"optic_plan_json": plan_json})

        # Store in clip_plan_assets
        assets = crud.get_assets_for_clip_plan(db_client, plan_data["id"])
        existing_asset = next((a for a in assets if a.get("segment_id") == sid), None)
        asset_data = {
            "asset_type": "image",
            "generation_status": "complete" if "error" not in img_result else "error",
            "download_url": img_result.get("image_url"),
            "error_message": img_result.get("error"),
        }
        if existing_asset:
            crud.update_clip_plan_asset(db_client, existing_asset["id"], asset_data)
        else:
            asset_data["clip_plan_id"] = plan_data["id"]
            asset_data["segment_id"] = sid
            seg = next((s for s in segments if s.get("segment_id") == sid), {})
            asset_data["start_time"] = seg.get("start_time")
            asset_data["end_time"] = seg.get("end_time")
            asset_data["duration_seconds"] = seg.get("duration_seconds")
            crud.create_clip_plan_asset(db_client, asset_data)

        return {
            "result": "image_generated" if "error" not in img_result else "image_error",
            "segment_id": sid,
            **img_result,
        }

    elif tool_name == "switch_asset_type":
        sid = args.get("segment_id")
        new_type = args.get("asset_type", "remotion")
        for s in segments:
            if s.get("segment_id") == sid:
                s["asset_type"] = new_type
                s["status"] = "pending"
                break
        plan_json["segments"] = segments
        crud.update_clip_plan(db_client, plan_data["id"], {"optic_plan_json": plan_json})
        return {"result": "asset_type_switched", "segment_id": sid, "asset_type": new_type}

    elif tool_name == "set_style":
        new_style = args.get("style", "business_clean")
        crud.update_clip_plan(db_client, plan_data["id"], {"niche_style": new_style})
        plan_data["niche_style"] = new_style
        return {"result": "style_changed", "style": new_style, "preset": STYLE_PRESETS.get(new_style)}

    elif tool_name == "approve_segment":
        sid = args.get("segment_id")
        advance = args.get("advance", True)
        for s in segments:
            if s.get("segment_id") == sid:
                s["status"] = "approved"
                break
        plan_json["segments"] = segments
        update_fields = {"optic_plan_json": plan_json}

        next_idx = None
        if advance:
            pending = [s for s in segments if s.get("status") not in ("approved",)]
            if pending:
                next_idx = pending[0]["segment_id"]

        crud.update_clip_plan(db_client, plan_data["id"], update_fields)
        if next_idx is not None:
            crud_optic.update_conversation(
                db_client, conversation_state.get("id"), {"current_segment_index": next_idx}
            )

        all_approved = all(s.get("status") == "approved" for s in segments)
        return {
            "result": "segment_approved",
            "segment_id": sid,
            "next_segment": next_idx,
            "all_complete": all_approved,
        }

    elif tool_name == "update_segment_code":
        sid = args.get("segment_id")
        find_str = args.get("find", "")
        replace_str = args.get("replace", "")

        # Get current code from assets
        assets = crud.get_assets_for_clip_plan(db_client, plan_data["id"])
        asset = next((a for a in assets if a.get("segment_id") == sid), None)
        if not asset or not asset.get("component_code"):
            return {"error": f"No existing code found for segment {sid}"}

        current_code = asset["component_code"]
        if find_str not in current_code:
            return {"error": f"Could not find the specified code snippet in segment {sid}"}

        new_code = current_code.replace(find_str, replace_str, 1)

        # Re-render with updated code
        render_result = remotion_render.render_custom_code(code=new_code)
        asset_update = {
            "component_code": new_code,
            "generation_status": "complete" if "error" not in render_result else "error",
            "file_path": render_result.get("file_path"),
            "download_url": render_result.get("download_url"),
            "error_message": render_result.get("error"),
        }
        crud.update_clip_plan_asset(db_client, asset["id"], asset_update)

        # Update segment status
        for s in segments:
            if s.get("segment_id") == sid:
                if "error" in render_result:
                    s["status"] = "error"
                    s["error"] = render_result["error"]
                else:
                    s["status"] = "rendered"
                    s["preview_url"] = render_result.get("download_url")
                break
        plan_json["segments"] = segments
        crud.update_clip_plan(db_client, plan_data["id"], {"optic_plan_json": plan_json})

        return {
            "result": "code_updated" if "error" not in render_result else "update_render_error",
            "segment_id": sid,
            **render_result,
        }

    return {"error": f"Unknown tool: {tool_name}"}


# ── Chat Processing ──────────────────────────────────────────────────────

def process_chat(
    conversation_id: str,
    user_message: str,
    image_urls: list[str] | None = None,
    db_client=None,
) -> dict:
    """Process a user message through the Optic agent.

    Returns {messages, plan, conversation, tool_results}.
    """
    from backend.database import crud, crud_optic

    if db_client is None:
        from backend.database import get_client
        db_client = get_client()

    # Load conversation
    conversation = crud_optic.get_conversation(db_client, conversation_id)
    clip_plan = crud.get_clip_plan(db_client, conversation["clip_plan_id"])

    # Load recent messages for context
    history = crud_optic.get_messages(db_client, conversation_id, limit=20)

    # Build system prompt
    system_prompt = _build_system_prompt(clip_plan, conversation)

    # Build messages array
    messages = [{"role": "system", "content": system_prompt}]

    for msg in history:
        entry = {"role": msg["role"], "content": msg["content"]}
        if msg.get("tool_calls"):
            entry["tool_calls"] = msg["tool_calls"]
        messages.append(entry)

    # Build user message (with optional image)
    if image_urls:
        content_parts = []
        for url in image_urls:
            content_parts.append({"type": "image_url", "image_url": {"url": url}})
        content_parts.append({"type": "text", "text": user_message})
        messages.append({"role": "user", "content": content_parts})
    else:
        messages.append({"role": "user", "content": user_message})

    # Save user message to DB
    crud_optic.create_message(
        db_client, conversation_id, "user", user_message,
        attachments=[{"type": "image", "url": u} for u in (image_urls or [])],
    )

    # Call LLM
    all_tool_results = []
    max_iterations = 5  # prevent infinite tool loops

    for iteration in range(max_iterations):
        try:
            response = _client.chat.completions.create(
                model=MODEL,
                messages=messages,
                tools=AGENT_TOOLS,
                max_tokens=8000,
                temperature=0.4,
            )
        except Exception as exc:
            log.error(f"[OpticAgent] LLM call failed: {exc}")
            error_msg = f"I'm having trouble thinking right now. Error: {str(exc)[:200]}"
            crud_optic.create_message(db_client, conversation_id, "assistant", error_msg)
            return {
                "messages": [{"role": "assistant", "content": error_msg}],
                "plan": clip_plan.get("optic_plan_json"),
                "conversation": conversation,
                "tool_results": [],
            }

        choice = response.choices[0]
        assistant_msg = choice.message

        # Save assistant message
        tool_calls_json = None
        if assistant_msg.tool_calls:
            tool_calls_json = [
                {
                    "id": tc.id,
                    "function": {"name": tc.function.name, "arguments": tc.function.arguments},
                }
                for tc in assistant_msg.tool_calls
            ]

        crud_optic.create_message(
            db_client, conversation_id, "assistant",
            assistant_msg.content or "",
            tool_calls=tool_calls_json,
        )

        # If no tool calls, we're done
        if not assistant_msg.tool_calls:
            break

        # Execute tool calls
        messages.append({
            "role": "assistant",
            "content": assistant_msg.content,
            "tool_calls": [
                {
                    "id": tc.id,
                    "type": "function",
                    "function": {"name": tc.function.name, "arguments": tc.function.arguments},
                }
                for tc in assistant_msg.tool_calls
            ],
        })

        # Refresh plan data after potential modifications
        clip_plan = crud.get_clip_plan(db_client, conversation["clip_plan_id"])
        conversation = crud_optic.get_conversation(db_client, conversation_id)

        for tc in assistant_msg.tool_calls:
            try:
                args = json.loads(tc.function.arguments)
            except json.JSONDecodeError:
                args = {}

            log.info(f"[OpticAgent] Executing tool: {tc.function.name}({args})")
            result = execute_tool(
                tc.function.name, args, clip_plan, conversation, db_client
            )
            all_tool_results.append({
                "tool": tc.function.name,
                "args": args,
                "result": result,
            })

            # Add tool result to messages for next iteration
            messages.append({
                "role": "tool",
                "tool_call_id": tc.id,
                "content": json.dumps(result),
            })

            # Save tool result to DB
            crud_optic.create_message(
                db_client, conversation_id, "tool_result",
                json.dumps(result),
                metadata={"tool": tc.function.name, "tool_call_id": tc.id},
            )

        # Refresh again after tool execution
        clip_plan = crud.get_clip_plan(db_client, conversation["clip_plan_id"])

    # Gather final response messages (from this turn)
    new_messages = crud_optic.get_messages(db_client, conversation_id, limit=50)
    # Filter to just the messages from this turn
    turn_messages = []
    for msg in reversed(new_messages):
        turn_messages.insert(0, msg)
        if msg["role"] == "user":
            break

    return {
        "messages": turn_messages,
        "plan": clip_plan.get("optic_plan_json"),
        "conversation": crud_optic.get_conversation(db_client, conversation_id),
        "tool_results": all_tool_results,
    }


def start_session(
    clip_plan_id: str,
    campaign_id: str,
    db_client=None,
) -> dict:
    """Create a conversation and send the initial analysis message."""
    from backend.database import crud, crud_optic

    if db_client is None:
        from backend.database import get_client
        db_client = get_client()

    # Check for existing conversation
    existing = crud_optic.get_conversation_by_clip_plan(db_client, clip_plan_id)
    if existing:
        # Resume existing conversation
        messages = crud_optic.get_messages(db_client, existing["id"], limit=50)
        clip_plan = crud.get_clip_plan(db_client, clip_plan_id)
        return {
            "conversation": existing,
            "messages": messages,
            "plan": clip_plan.get("optic_plan_json"),
            "resumed": True,
        }

    # Create new conversation
    conversation = crud_optic.create_conversation(db_client, clip_plan_id, campaign_id)
    clip_plan = crud.get_clip_plan(db_client, clip_plan_id)

    # Set initial segment index
    plan_json = clip_plan.get("optic_plan_json") or {}
    segments = plan_json.get("segments", [])
    if segments:
        crud_optic.update_conversation(
            db_client, conversation["id"],
            {"current_segment_index": segments[0].get("segment_id", 1)},
        )

    # Send initial analysis message through the agent
    caption_preview = (clip_plan.get("caption_text") or "")[:500]
    initial_msg = (
        f"I've just started a new session. Here are the captions for this video:\n\n"
        f"{caption_preview}\n\n"
        f"The current b-roll plan has {len(segments)} segments. "
        f"Please introduce yourself and present the plan overview, then ask what I'd like to work on first."
    )

    result = process_chat(
        conversation_id=conversation["id"],
        user_message=initial_msg,
        db_client=db_client,
    )
    result["resumed"] = False
    return result
