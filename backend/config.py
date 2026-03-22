import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).parent / '.env')

DATABASE_URL: str = os.environ["DATABASE_URL"]
SUPABASE_SECRET_KEY: str = os.environ["SUPABASE_SECRET_KEY"]
LLM_API_KEY: str = os.environ["LLM_API_KEY"]
OPTIC_LLM_API_KEY: str = os.getenv("OPTIC_LLM_API_KEY", os.environ["LLM_API_KEY"])
WAVESPEED_API_KEY: str = os.getenv("WAVESPEED_API_KEY", "")
PORT: int = int(os.getenv("PORT", "8000"))
