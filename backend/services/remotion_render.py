"""Remotion rendering service — preset and custom code rendering via CLI."""

import logging
import os
import shutil
import subprocess
import uuid
from pathlib import Path

log = logging.getLogger(__name__)

# Paths relative to project root
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
REMOTION_DIR = _PROJECT_ROOT / "remotion-components"
GENERATED_DIR = REMOTION_DIR / "src" / "generated"
RENDERS_DIR = REMOTION_DIR / "out" / "renders"
UPLOADS_DIR = REMOTION_DIR / "public" / "uploads"
ENTRY_FILE = REMOTION_DIR / "src" / "index.ts"

# Ensure output directories exist
GENERATED_DIR.mkdir(parents=True, exist_ok=True)
RENDERS_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def _find_npx() -> str:
    """Find npx executable, handling Windows npx.cmd."""
    npx = shutil.which("npx")
    if npx:
        return npx
    npx_cmd = shutil.which("npx.cmd")
    if npx_cmd:
        return npx_cmd
    raise FileNotFoundError("npx not found in PATH. Install Node.js to render Remotion compositions.")


def _run_render(
    entry: str,
    composition_id: str,
    output_path: str,
    props_json: str | None = None,
    timeout: int = 120,
) -> dict:
    """Run `npx remotion render` and return result dict."""
    npx = _find_npx()
    cmd = [
        npx, "remotion", "render",
        entry, composition_id,
        output_path,
        "--codec=vp9",
    ]
    if props_json:
        cmd.extend(["--props", props_json])

    log.info(f"[Render] Running: {' '.join(cmd)}")
    try:
        result = subprocess.run(
            cmd,
            cwd=str(REMOTION_DIR),
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=(os.name == "nt"),  # shell=True needed on Windows for npx
        )
        if result.returncode != 0:
            error = result.stderr.strip() or result.stdout.strip()
            log.error(f"[Render] Failed: {error}")
            return {"error": error}

        log.info(f"[Render] Success: {output_path}")
        return {
            "file_path": output_path,
            "download_url": f"/api/renders/{os.path.basename(output_path)}",
        }
    except subprocess.TimeoutExpired:
        return {"error": f"Render timed out after {timeout}s"}
    except Exception as exc:
        return {"error": f"Render failed: {exc}"}


def render_preset(
    composition_id: str,
    props: dict,
    output_filename: str | None = None,
) -> dict:
    """Render one of the 6 existing preset compositions with given props."""
    import json

    if not output_filename:
        output_filename = f"{composition_id}_{uuid.uuid4().hex[:8]}.webm"
    output_path = str(RENDERS_DIR / output_filename)
    props_json = json.dumps(props)

    return _run_render(
        entry=str(ENTRY_FILE),
        composition_id=composition_id,
        output_path=output_path,
        props_json=props_json,
    )


def render_custom_code(
    code: str,
    composition_id: str = "MyComposition",
    duration_frames: int = 90,
    fps: int = 30,
    output_filename: str | None = None,
) -> dict:
    """Write generated React/Remotion code to a temp file, create an entry point, and render."""
    render_id = uuid.uuid4().hex[:8]
    comp_file = GENERATED_DIR / f"comp_{render_id}.tsx"
    entry_file = GENERATED_DIR / f"entry_{render_id}.ts"

    if not output_filename:
        output_filename = f"custom_{render_id}.webm"
    output_path = str(RENDERS_DIR / output_filename)

    try:
        # Write the component code
        comp_file.write_text(code, encoding="utf-8")

        # Create a temp entry point that registers the component
        entry_code = f"""import {{registerRoot}} from 'remotion';
import {{Composition}} from 'remotion';
import React from 'react';
import {{MyComposition}} from './comp_{render_id}';

const Root: React.FC = () => {{
  return (
    <Composition
      id="{composition_id}"
      component={{MyComposition}}
      durationInFrames={{{duration_frames}}}
      fps={{{fps}}}
      width={{1080}}
      height={{1920}}
      defaultProps={{{{}}}}
    />
  );
}};

registerRoot(Root);
"""
        entry_file.write_text(entry_code, encoding="utf-8")

        result = _run_render(
            entry=str(entry_file),
            composition_id=composition_id,
            output_path=output_path,
        )
        return result

    finally:
        # Clean up temp files
        for f in (comp_file, entry_file):
            try:
                f.unlink(missing_ok=True)
            except Exception:
                pass


def save_upload(file_bytes: bytes, original_filename: str) -> dict:
    """Save an uploaded image to the public/uploads directory."""
    ext = Path(original_filename).suffix or ".png"
    filename = f"{uuid.uuid4().hex[:12]}{ext}"
    filepath = UPLOADS_DIR / filename
    filepath.write_bytes(file_bytes)
    return {
        "filename": filename,
        "file_path": str(filepath),
        "static_path": f"uploads/{filename}",
        "url": f"/api/renders/../public/uploads/{filename}",
    }
