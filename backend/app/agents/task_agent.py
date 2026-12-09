import json
from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.llm import get_smart_llm, invoke_structured_with_retry
from app.db.models import Task
from app.schemas.agent_schemas import PrioritizedPlan

TASK_SYSTEM_PROMPT = """You are a Task Prioritization Agent using the Eisenhower Matrix.
Given the user's open tasks and deterministic baseline scores, rank them from highest to lowest priority.
Quadrants:
- "Do First" (high impact >= 3, high urgency >= 3)
- "Schedule" (high impact >= 3, lower urgency < 3)
- "Delegate" (lower impact < 3, high urgency >= 3)
- "Eliminate" (lower impact < 3, lower urgency < 3)
Preserve exact task_id strings from the input."""


def compute_eisenhower_metrics(
    impact: int,
    urgency: int,
    due_at: datetime | None,
    now: datetime,
) -> tuple[float, str]:
    """Deterministically compute priority score and Eisenhower quadrant in Python."""
    deadline_boost = 0.0
    if due_at is not None:
        due_aware = due_at if due_at.tzinfo else due_at.replace(tzinfo=now.tzinfo)
        hours_left = (due_aware - now).total_seconds() / 3600.0
        if hours_left <= 0:
            deadline_boost = 3.0
        elif hours_left <= 24:
            deadline_boost = 2.0
        elif hours_left <= 72:
            deadline_boost = 1.0

    score = round(impact * 1.5 + urgency * 1.5 + deadline_boost, 2)
    if impact >= 3 and urgency >= 3:
        quadrant = "Do First"
    elif impact >= 3 and urgency < 3:
        quadrant = "Schedule"
    elif impact < 3 and urgency >= 3:
        quadrant = "Delegate"
    else:
        quadrant = "Eliminate"
    return score, quadrant


async def run_task_agent(
    instruction: str,
    user_id: UUID,
    user_timezone: str,
    db: AsyncSession,
    recent_messages: list[BaseMessage] | None = None,
    persist: bool = True,
) -> PrioritizedPlan:
    """Prioritize user's open tasks using deterministic Eisenhower math + 120B LLM."""
    result = await db.execute(
        select(Task).where(Task.user_id == user_id, Task.status != "done")
    )
    tasks = list(result.scalars().all())
    if not tasks:
        return PrioritizedPlan(
            ranked_tasks=[],
            recommended_focus="No open tasks.",
            summary="You currently have no pending tasks to prioritize.",
        )

    tz = ZoneInfo(user_timezone)
    now = datetime.now(tz)
    task_map = {str(t.id): t for t in tasks}

    task_summaries = []
    for t in tasks:
        base_score, base_quadrant = compute_eisenhower_metrics(
            t.impact, t.urgency, t.due_at, now
        )
        task_summaries.append(
            {
                "task_id": str(t.id),
                "title": t.title,
                "status": t.status,
                "impact": t.impact,
                "urgency": t.urgency,
                "estimated_mins": t.estimated_mins,
                "due_at": t.due_at.astimezone(tz).isoformat() if t.due_at else None,
                "baseline_score": base_score,
                "baseline_quadrant": base_quadrant,
            }
        )

    messages: list[BaseMessage] = [
        SystemMessage(content=TASK_SYSTEM_PROMPT),
        *(recent_messages[-6:] if recent_messages else []),
        HumanMessage(
            content=(
                f"Instruction: {instruction}\n"
                f"Current Local Time: {now.isoformat()}\n\n"
                f"Open Tasks:\n{json.dumps(task_summaries)}"
            )
        ),
    ]

    plan = await invoke_structured_with_retry(
        get_smart_llm(), PrioritizedPlan, messages
    )

    if persist:
        for item in plan.ranked_tasks:
            task_obj = task_map.get(item.task_id)
            if task_obj is not None:
                task_obj.priority_score = item.priority_score
                task_obj.quadrant = item.quadrant
        await db.commit()

    return plan
