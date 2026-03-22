"""CRUD operations for Strategy conversations and messages."""

from datetime import datetime, timezone


# ── Conversation CRUD ─────────────────────────────────────────────


def create_conversation(client, title: str = "New chat") -> dict:
    result = client.table("strategy_conversations").insert({
        "title": title,
    }).execute()
    return result.data[0]


def get_conversation(client, conversation_id: str) -> dict:
    result = (
        client.table("strategy_conversations")
        .select("*")
        .eq("id", conversation_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No conversation found with id {conversation_id}")
    return result.data[0]


def list_conversations(client) -> list[dict]:
    result = (
        client.table("strategy_conversations")
        .select("*")
        .order("updated_at", desc=True)
        .execute()
    )
    return result.data


def update_conversation(client, conversation_id: str, fields: dict) -> dict:
    fields["updated_at"] = datetime.now(timezone.utc).isoformat()
    result = (
        client.table("strategy_conversations")
        .update(fields)
        .eq("id", conversation_id)
        .execute()
    )
    if not result.data:
        raise ValueError(f"No conversation found with id {conversation_id}")
    return result.data[0]


def delete_conversation(client, conversation_id: str) -> None:
    client.table("strategy_conversations").delete().eq("id", conversation_id).execute()


# ── Message CRUD ──────────────────────────────────────────────────


def create_message(client, conversation_id: str, role: str, content: str) -> dict:
    data = {
        "conversation_id": conversation_id,
        "role": role,
        "content": content,
    }
    result = client.table("strategy_messages").insert(data).execute()
    # Touch the parent conversation's updated_at
    update_conversation(client, conversation_id, {})
    return result.data[0]


def get_messages(client, conversation_id: str, limit: int = 100) -> list[dict]:
    result = (
        client.table("strategy_messages")
        .select("*")
        .eq("conversation_id", conversation_id)
        .order("created_at")
        .limit(limit)
        .execute()
    )
    return result.data
