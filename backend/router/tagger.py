from openai import OpenAI
from backend.config import LLM_API_KEY

_client = OpenAI(
    api_key=LLM_API_KEY,
    base_url="https://openrouter.ai/api/v1",
)


def tag_sub_niche(title: str, description: str | None, category: str) -> str:
    prompt = (
        f"Campaign title: {title}\n"
        f"Category: {category}\n"
        f"Description: {description or 'N/A'}\n\n"
        "Return only a 1-2 word sub-niche label (e.g. 'Skincare', 'Crypto Tool', 'Mobile Game'). "
        "No explanation, just the label."
    )
    try:
        response = _client.chat.completions.create(
            model="x-ai/grok-4.1-fast",
            messages=[
                {
                    "role": "system",
                    "content": (
                        f"Categorize this {category} campaign into a specific 1-2 word sub-niche. "
                        "Respond with only the sub-niche label, nothing else."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            max_tokens=10,
            temperature=0,
        )
        return response.choices[0].message.content.strip()
    except Exception:
        return "Unknown"
