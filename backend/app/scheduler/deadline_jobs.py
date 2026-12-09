import logging
from datetime import datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from fastapi import HTTPException
from sqlalchemy import select

from app.agents.deadline_agent import (
    evaluate_deadlines_deterministic,
    run_deadline_agent,
)
from app.db.database import AsyncSessionLocal
from app.db.models import DeadlineAlert, Task, User
from app.integrations import gcal_client
from app.integrations.google_oauth import get_google_credentials

logger = logging.getLogger(__name__)

_scheduler: AsyncIOScheduler | None = None


async def scan_deadlines_for_all_users() -> None:
    """Run zero-waste Python deadline checks; invoke Groq only when overdue or slack < 2h."""
    async with AsyncSessionLocal() as db:
        users_result = await db.execute(
            select(User)
            .join(Task, Task.user_id == User.id)
            .where(Task.status != "done", Task.due_at.is_not(None))
            .distinct()
        )
        users = list(users_result.scalars().all())

        for user in users:
            try:
                await _scan_single_user(user, db)
            except Exception:
                logger.exception("Deadline scan failed for user %s", user.id)


async def _scan_single_user(user: User, db) -> None:
    tasks_result = await db.execute(
        select(Task).where(
            Task.user_id == user.id,
            Task.status != "done",
            Task.due_at.is_not(None),
        )
    )
    tasks = list(tasks_result.scalars().all())
    if not tasks:
        return

    tz = ZoneInfo(user.timezone)
    now = datetime.now(tz)
    max_due = max(
        (t.due_at.astimezone(tz) if t.due_at.tzinfo else t.due_at.replace(tzinfo=tz))
        for t in tasks
        if t.due_at is not None
    )
    window_end = max(max_due, now + timedelta(days=1))

    events: list[dict] = []
    try:
        creds = await get_google_credentials(user.id, db)
        events = await gcal_client.list_events(
            creds, time_min=now, time_max=window_end, tz_name=user.timezone
        )
    except HTTPException:
        events = []

    deterministic_items = evaluate_deadlines_deterministic(
        tasks, events, now, user.timezone
    )
    urgent_items = [
        item
        for item in deterministic_items
        if item.severity == "overdue" or item.slack_hours < 2.0
    ]
    if not urgent_items:
        # Zero-waste: skip Groq call completely when no task is overdue or < 2h slack
        return

    ai_recommendations: dict[str, str] = {}
    try:
        report = await run_deadline_agent(
            instruction="Background deadline scan: provide concise recovery actions for urgent tasks.",
            user_id=user.id,
            user_timezone=user.timezone,
            db=db,
            force_llm=True,
        )
        ai_recommendations = {i.task_id: i.recommendation for i in report.items}
    except Exception:
        logger.exception("Groq deadline recommendation failed for user %s", user.id)

    for item in urgent_items:
        task_uuid = UUID(item.task_id)
        existing_result = await db.execute(
            select(DeadlineAlert).where(
                DeadlineAlert.user_id == user.id,
                DeadlineAlert.task_id == task_uuid,
                DeadlineAlert.severity == item.severity,
                DeadlineAlert.is_read.is_(False),
            )
        )
        if existing_result.scalar_one_or_none() is not None:
            continue

        alert = DeadlineAlert(
            user_id=user.id,
            task_id=task_uuid,
            severity=item.severity,
            slack_hours=item.slack_hours,
            ai_recommendation=ai_recommendations.get(
                item.task_id, item.recommendation
            ),
            is_read=False,
        )
        db.add(alert)

    await db.commit()


async def morning_briefing_job() -> None:
    """Morning 08:00 briefing scan for urgent/overdue tasks."""
    await scan_deadlines_for_all_users()


def start_scheduler() -> AsyncIOScheduler:
    """Start the APScheduler background deadline jobs."""
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        return _scheduler

    _scheduler = AsyncIOScheduler()
    _scheduler.add_job(
        scan_deadlines_for_all_users,
        trigger=IntervalTrigger(hours=2),
        id="deadline_2h_scan",
        replace_existing=True,
    )
    _scheduler.add_job(
        morning_briefing_job,
        trigger=CronTrigger(hour=8, minute=0),
        id="morning_briefing",
        replace_existing=True,
    )
    _scheduler.start()
    return _scheduler


def stop_scheduler() -> None:
    """Shut down the APScheduler instance cleanly."""
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        _scheduler.shutdown(wait=False)
    _scheduler = None
