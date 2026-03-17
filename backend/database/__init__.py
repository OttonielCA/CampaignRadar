from supabase import create_client, Client
from backend.config import DATABASE_URL, SUPABASE_SECRET_KEY


def get_client() -> Client:
    return create_client(DATABASE_URL, SUPABASE_SECRET_KEY)
