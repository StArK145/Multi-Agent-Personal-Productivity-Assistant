import json
from datetime import datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm import get_fast_llm, invoke_structured_with_retry
from app.integrations import gcal_client
from app.integrations.google_oauth import get_google_credentials
from app.schemas.agent_schemas import CalendarAction

CALENDAR_SYSTEM_PROMPT = """You are a precise Calendar Management Agent.
Use ONLY the provided current local time, upcoming events, and pre-computed free slots.
Rules:
- If the user asks about availability or free time, set action="query_availability".
- If the user asks to schedule or create a calendar event, set action="create_event", provide exact ISO-8601 start_iso and end_iso with timezone offset, and set requires_approval=true.
- If no calendar action is needed, set action="none".
- Never invent events or free slots that are not in the provided context."""


async def run_calendar_agent(
    instruction: str,
    user_id: UUID,
    user_timezone: str,
    db: AsyncSession,
    recent_messages: list[BaseMessage] | None = None,
) -> CalendarAction:
    """Analyze calendar availability or prepare a HITL-gated event proposal."""
    creds = await get_google_credentials(user_id, db)
    tz = ZoneInfo(user_timezone)
    now = datetime.now(tz)
    window_end = now + timedelta(days=7)

    events = await gcal_client.list_events(
        creds, time_min=now, time_max=window_end, tz_name=user_timezone, max_results=30
    )
    free_slots = gcal_client.compute_free_slots(
        events,
        window_start=now,
        window_end=window_end,
        duration_mins=30,
        tz_name=user_timezone,
    )

    context_payload = {
        "current_local_time": now.isoformat(),
        "timezone": user_timezone,
        "upcoming_events": events[:15],
        "free_slots_next_7_days": free_slots[:12],
    }

    messages: list[BaseMessage] = [
        SystemMessage(content=CALENDAR_SYSTEM_PROMPT),
        *(recent_messages[-6:] if recent_messages else []),
        HumanMessage(
            content=(
                f"Instruction: {instruction}\n\n"
                f"Calendar Context:\n{json.dumps(context_payload)}"
            )
        ),
    ]

    result = await invoke_structured_with_retry(
        get_fast_llm(), CalendarAction, messages
    )

    # Deterministic overlap verification in Python
    if result.start_iso and result.end_iso:
        prop_start = gcal_client.parse_dt(result.start_iso, user_timezone)
        prop_end = gcal_client.parse_dt(result.end_iso, user_timezone)
        result.conflicts = gcal_client.find_overlaps(
            events, prop_start, prop_end, tz_name=user_timezone
        )

    if result.action == "query_availability" and not result.free_slots:
        result.free_slots = free_slots[:10]

    result.requires_approval = result.action == "create_event"
    return result
