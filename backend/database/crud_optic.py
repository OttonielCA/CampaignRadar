"""CRUD operations for Optic conversations and messages."""

from datetime import datetime, timezone


# ── Conversation CRUD ─────────────────────────────────────────────

def create_conversation(client, clip_plan_id: str, campaign_id: str) -> dict:
    result = client.table("optic_conversations").insert({
        "clip_plan_id": clip_plan_id,
        "campaign_id": campaign_id,
    }).execute()
    return result.data[0]


def get_conversation(client, conversation_id: str) -> dict:
    result = (
        client.table("optic_conversations")
        .select("*")
        .eq("id", conversation_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No conversation found with id {conversation_id}")
    return result.data[0]


def get_conversation_by_clip_plan(client, clip_plan_id: str) -> dict | None:
    result = (
        client.table("optic_conversations")
        .select("*")
        .eq("clip_plan_id", clip_plan_id)
        .execute()
    )
    return result.data[0] if result.data else None


def get_conversations_for_campaign(client, campaign_id: str) -> list[dict]:
    result = (
        client.table("optic_conversations")
        .select("*")
        .eq("campaign_id", campaign_id)
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


def update_conversation(client, conversation_id: str, fields: dict) -> dict:
    fields["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = (
        client.table("optic_conversations")
        .update(fields)
        .eq("id", conversation_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No conversation found with id {conversation_id}")
    return result.data[0]


# ── Message CRUD ──────────────────────────────────────────────────

def create_message(
    client,
    conversation_id: str,
    role: str,
    content: str,
    tool_calls: dict | list | None = None,
    attachments: list | None = None,
    metadata: dict | None = None,
) -> dict:
    data = {
        "conversation_id": conversation_id,
        "role": role,
        "content": content,
    }
    if tool_calls is not None:
        data["tool_calls"] = tool_calls
    if attachments is not None:
        data["attachments"] = attachments
    if metadata is not None:
        data["metadata"] = metadata
    result = client.table("optic_messages").insert(data).execute()
    return result.data[0]


def get_messages(client, conversation_id: str, limit: int = 50) -> list[dict]:
    result = (
        client.table("optic_messages")
        .select("*")
        .eq("conversation_id", conversation_id)
        .order("created_at")
        .limit(limit)
        .execute()
    )
    return result.data
