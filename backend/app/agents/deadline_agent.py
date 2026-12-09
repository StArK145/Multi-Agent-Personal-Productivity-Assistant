import json
from datetime import datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm import get_fast_llm, invoke_structured_with_retry
from app.db.models import Task
from app.integrations import gcal_client
from app.integrations.google_oauth import get_google_credentials
from app.schemas.agent_schemas import DeadlineReport, DeadlineRiskItem

DEADLINE_SYSTEM_PROMPT = """You are a Deadline Monitoring Agent.
You are given deterministic slack-hour calculations comparing each task's due date against real Google Calendar availability.
Provide concise, actionable recommendations for at-risk tasks (overdue, critical, warning).
Preserve exact task_id, severity, slack_hours, and free_hours_before_due values."""


def evaluate_deadlines_deterministic(
    tasks: list[Task],
    events: list[dict],
    now: datetime,
    tz_name: str = "Asia/Kolkata",
) -> list[DeadlineRiskItem]:
    """Compare task deadlines against real calendar free slots in pure Python."""
    tz = ZoneInfo(tz_name)
    now_local = now.astimezone(tz) if now.tzinfo else now.replace(tzinfo=tz)
    items: list[DeadlineRiskItem] = []

    for task in tasks:
        if task.due_at is None or task.status == "done":
            continue
        due_local = (
            task.due_at.astimezone(tz)
            if task.due_at.tzinfo
            else task.due_at.replace(tzinfo=tz)
        )
        est_hours = (task.estimated_mins or 60) / 60.0

        if due_local <= now_local:
            free_hours = 0.0
            slack_hours = round((due_local - now_local).total_seconds() / 3600.0, 2)
            severity = "overdue"
            rec = "Task is overdue. Reschedule or complete immediately."
        else:
            free_slots = gcal_client.compute_free_slots(
                events,
                window_start=now_local,
                window_end=due_local,
                duration_mins=15,
                tz_name=tz_name,
            )
            free_mins = sum(int(slot["duration_mins"]) for slot in free_slots)
            free_hours = round(free_mins / 60.0, 2)
            slack_hours = round(free_hours - est_hours, 2)

            if slack_hours < 0:
                severity = "overdue"
                rec = "Not enough free calendar time before deadline. Reschedule or delegate."
            elif slack_hours < 2:
                severity = "critical"
                rec = "Critical slack (< 2h). Block focus time immediately."
            elif slack_hours < 8:
                severity = "warning"
                rec = "Tight schedule (< 8h slack). Reserve a calendar slot soon."
            else:
                severity = "ok"
                rec = "On track with sufficient calendar availability."

        items.append(
            DeadlineRiskItem(
                task_id=str(task.id),
                title=task.title,
                due_at_iso=due_local.isoformat(),
                severity=severity,
                slack_hours=slack_hours,
                free_hours_before_due=free_hours,
                recommendation=rec,
            )
        )

    return items


async def run_deadline_agent(
    instruction: str,
    user_id: UUID,
    user_timezone: str,
    db: AsyncSession,
    recent_messages: list[BaseMessage] | None = None,
    force_llm: bool = False,
) -> DeadlineReport:
    """Assess task deadlines against Google Calendar free time (zero-waste LLM usage)."""
    result = await db.execute(
        select(Task).where(
            Task.user_id == user_id,
            Task.status != "done",
            Task.due_at.is_not(None),
        )
    )
    tasks = list(result.scalars().all())
    if not tasks:
        return DeadlineReport(
            items=[],
            at_risk_count=0,
            summary="No open tasks with deadlines found.",
        )

    tz = ZoneInfo(user_timezone)
    now = datetime.now(tz)
    max_due = max(
        (t.due_at.astimezone(tz) if t.due_at.tzinfo else t.due_at.replace(tzinfo=tz))
        for t in tasks
        if t.due_at is not None
    )
    window_end = max(max_due, now + timedelta(days=1))

    events: list[dict] = []
    try:
        creds = await get_google_credentials(user_id, db)
        events = await gcal_client.list_events(
            creds, time_min=now, time_max=window_end, tz_name=user_timezone
        )
    except HTTPException:
        # Gracefully degrade if Google OAuth is not connected yet
        events = []

    items = evaluate_deadlines_deterministic(tasks, events, now, user_timezone)
    at_risk = [i for i in items if i.severity in ("overdue", "critical", "warning")]

    if not at_risk and not force_llm:
        return DeadlineReport(
            items=items,
            at_risk_count=0,
            summary="All upcoming task deadlines have sufficient calendar slack.",
        )

    messages: list[BaseMessage] = [
        SystemMessage(content=DEADLINE_SYSTEM_PROMPT),
        *(recent_messages[-6:] if recent_messages else []),
        HumanMessage(
            content=(
                f"Instruction: {instruction}\n"
                f"Current Local Time: {now.isoformat()}\n\n"
                f"Deterministic Deadline Analysis:\n"
                f"{json.dumps([i.model_dump() for i in items])}"
            )
        ),
    ]

    report = await invoke_structured_with_retry(
        get_fast_llm(), DeadlineReport, messages
    )
    report.at_risk_count = len(at_risk)
    return report
