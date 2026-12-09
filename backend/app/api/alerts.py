from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.security import get_current_user
from app.db.database import get_db
from app.db.models import DeadlineAlert, Task, User

router = APIRouter(prefix="/alerts", tags=["alerts"])


class AlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    task_id: UUID
    task_title: str | None = None
    severity: str
    slack_hours: float
    ai_recommendation: str | None
    is_read: bool
    created_at: datetime


@router.get("", response_model=list[AlertResponse])
async def list_alerts(
    unread_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AlertResponse]:
    """List deadline alerts for the authenticated user."""
    stmt = (
        select(DeadlineAlert, Task.title)
        .outerjoin(Task, DeadlineAlert.task_id == Task.id)
        .where(DeadlineAlert.user_id == current_user.id)
    )
    if unread_only:
        stmt = stmt.where(DeadlineAlert.is_read.is_(False))
    stmt = stmt.order_by(DeadlineAlert.created_at.desc())

    result = await db.execute(stmt)
    return [
        AlertResponse(
            id=alert.id,
            user_id=alert.user_id,
            task_id=alert.task_id,
            task_title=task_title,
            severity=alert.severity,
            slack_hours=alert.slack_hours,
            ai_recommendation=alert.ai_recommendation,
            is_read=alert.is_read,
            created_at=alert.created_at,
        )
        for alert, task_title in result.all()
    ]


@router.patch("/{alert_id}/read", response_model=AlertResponse)
async def mark_alert_read(
    alert_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AlertResponse:
    """Mark a deadline alert as read."""
    result = await db.execute(
        select(DeadlineAlert, Task.title)
        .outerjoin(Task, DeadlineAlert.task_id == Task.id)
        .where(
            DeadlineAlert.id == alert_id,
            DeadlineAlert.user_id == current_user.id,
        )
    )
    row = result.first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Alert not found.",
        )

    alert, task_title = row
    alert.is_read = True
    await db.commit()
    await db.refresh(alert)

    return AlertResponse(
        id=alert.id,
        user_id=alert.user_id,
        task_id=alert.task_id,
        task_title=task_title,
        severity=alert.severity,
        slack_hours=alert.slack_hours,
        ai_recommendation=alert.ai_recommendation,
        is_read=alert.is_read,
        created_at=alert.created_at,
    )
