import json
from uuid import UUID

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm import get_smart_llm, invoke_structured_with_retry
from app.integrations import gmail_client
from app.integrations.google_oauth import get_google_credentials
from app.schemas.agent_schemas import EmailDraft

EMAIL_SYSTEM_PROMPT = """You are a helpful Email Drafting Agent.
Use the provided recent Gmail thread previews (already truncated) and user instruction.
Rules:
- If the user only wants to read/summarize emails, set action="read_only", requires_approval=false, and put the summary in summary.
- If the user wants to draft a reply or new email, set action="create_draft" and requires_approval=true.
- If the user explicitly asks to send an email, set action="send_email" and requires_approval=true.
- Keep email bodies concise, clear, and professional."""


async def run_email_agent(
    instruction: str,
    user_id: UUID,
    db: AsyncSession,
    recent_messages: list[BaseMessage] | None = None,
    query: str = "",
) -> EmailDraft:
    """Read recent Gmail context and draft a HITL-gated reply or new email."""
    creds = await get_google_credentials(user_id, db)
    threads = await gmail_client.list_threads(creds, query=query, max_results=5)

    messages: list[BaseMessage] = [
        SystemMessage(content=EMAIL_SYSTEM_PROMPT),
        *(recent_messages[-6:] if recent_messages else []),
        HumanMessage(
            content=(
                f"Instruction: {instruction}\n\n"
                f"Recent Gmail Threads:\n{json.dumps(threads)}"
            )
        ),
    ]

    result = await invoke_structured_with_retry(get_smart_llm(), EmailDraft, messages)
    result.requires_approval = result.action in ("create_draft", "send_email")
    return result
