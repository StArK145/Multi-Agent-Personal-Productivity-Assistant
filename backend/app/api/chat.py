import uuid
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from langchain_core.messages import HumanMessage
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.graph import get_graph
from app.auth.security import get_current_user
from app.db.database import get_db
from app.db.models import PendingApproval, User

router = APIRouter(prefix="/chat", tags=["chat"])

RECURSION_LIMIT = 25


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    thread_id: str | None = None


class ApproveRequest(BaseModel):
    approval_id: UUID
    approved: bool
    edited_payload: dict[str, Any] | None = None


class ChatResponse(BaseModel):
    status: Literal["completed", "needs_approval"]
    thread_id: str
    response: str = ""
    approval_id: UUID | None = None
    action_type: str | None = None
    payload: dict[str, Any] | None = None
    calendar_result: dict[str, Any] | None = None
    email_draft: dict[str, Any] | None = None
    prioritized_plan: dict[str, Any] | None = None
    deadline_report: dict[str, Any] | None = None


async def _handle_graph_outcome(
    graph: CompiledStateGraph,
    config: dict[str, Any],
    thread_id: str,
    user_id: UUID,
    db: AsyncSession,
    result_state: dict[str, Any],
) -> ChatResponse:
    """Inspect graph state for HITL interrupts or return the completed response."""
    snapshot = await graph.aget_state(config)
    interrupts = []
    for task in snapshot.tasks:
        if getattr(task, "interrupts", None):
            interrupts.extend(task.interrupts)

    if interrupts:
        interrupt_val = interrupts[0].value
        action_type = (
            interrupt_val.get("action_type", "unknown")
            if isinstance(interrupt_val, dict)
            else "unknown"
        )
        action_payload = (
            interrupt_val.get("payload", {})
            if isinstance(interrupt_val, dict)
            else {"raw": interrupt_val}
        )

        approval = PendingApproval(
            user_id=user_id,
            thread_id=thread_id,
            action_type=action_type,
            payload_json=action_payload,
            status="pending",
        )
        db.add(approval)
        await db.commit()
        await db.refresh(approval)

        return ChatResponse(
            status="needs_approval",
            thread_id=thread_id,
            approval_id=approval.id,
            action_type=action_type,
            payload=action_payload,
        )

    return ChatResponse(
        status="completed",
        thread_id=thread_id,
        response=result_state.get("final_response", ""),
        calendar_result=result_state.get("calendar_result"),
        email_draft=result_state.get("email_draft"),
        prioritized_plan=result_state.get("prioritized_plan"),
        deadline_report=result_state.get("deadline_report"),
    )


@router.post("", response_model=ChatResponse)
async def chat(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ChatResponse:
    """Invoke the multi-agent Supervisor graph for a user prompt."""
    thread_id = payload.thread_id or str(uuid.uuid4())
    graph = get_graph()
    config: dict[str, Any] = {
        "configurable": {"thread_id": thread_id},
        "recursion_limit": RECURSION_LIMIT,
    }

    initial_state = {
        "messages": [HumanMessage(content=payload.message)],
        "user_id": str(current_user.id),
        "user_timezone": current_user.timezone,
        "step_count": 0,
        "calendar_result": None,
        "email_draft": None,
        "prioritized_plan": None,
        "deadline_report": None,
        "final_response": "",
    }

    result_state = await graph.ainvoke(initial_state, config=config)
    return await _handle_graph_outcome(
        graph, config, thread_id, current_user.id, db, result_state
    )


@router.post("/approve", response_model=ChatResponse)
async def approve_action(
    payload: ApproveRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ChatResponse:
    """Approve or reject a HITL-gated external write action and resume the graph."""
    result = await db.execute(
        select(PendingApproval).where(
            PendingApproval.id == payload.approval_id,
            PendingApproval.user_id == current_user.id,
        )
    )
    approval = result.scalar_one_or_none()
    if approval is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending approval not found.",
        )
    if approval.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Approval already resolved with status '{approval.status}'.",
        )

    graph = get_graph()
    config: dict[str, Any] = {
        "configurable": {"thread_id": approval.thread_id},
        "recursion_limit": RECURSION_LIMIT,
    }

    resume_value = {
        "approved": payload.approved,
        "edited_payload": payload.edited_payload or {},
    }
    # Resume the graph before committing the approval status so transient
    # failures (e.g. Google API or expired token) leave the approval pending
    # and allow the user to retry.
    result_state = await graph.ainvoke(Command(resume=resume_value), config=config)

    approval.status = "approved" if payload.approved else "rejected"
    await db.commit()

    return await _handle_graph_outcome(
        graph, config, approval.thread_id, current_user.id, db, result_state
    )
