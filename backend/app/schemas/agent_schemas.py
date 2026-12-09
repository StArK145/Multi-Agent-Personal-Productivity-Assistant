from typing import Literal

from pydantic import BaseModel, Field


class SupervisorDecision(BaseModel):
    """Routing decision produced by the Supervisor node."""

    next_agent: Literal[
        "calendar_agent",
        "email_agent",
        "task_agent",
        "deadline_agent",
        "FINISH",
    ]
    subtask_instruction: str = Field(
        description="Concise instruction for the chosen specialist agent, or final synthesis note."
    )
    reasoning: str = Field(default="")


class CalendarAction(BaseModel):
    """Structured output from the Calendar Management Agent."""

    action: Literal["query_availability", "propose_event", "create_event", "none"]
    summary: str = Field(default="", description="Event title or availability summary.")
    start_iso: str | None = Field(
        default=None, description="ISO-8601 start datetime with timezone offset."
    )
    end_iso: str | None = Field(
        default=None, description="ISO-8601 end datetime with timezone offset."
    )
    description: str | None = None
    attendees: list[str] = Field(default_factory=list)
    free_slots: list[dict[str, str]] = Field(default_factory=list)
    conflicts: list[dict[str, str]] = Field(default_factory=list)
    requires_approval: bool = False
    notes: str = ""


class EmailDraft(BaseModel):
    """Structured output from the Email Drafting Agent."""

    action: Literal["read_only", "create_draft", "send_email"]
    to: str = Field(default="", description="Recipient email address.")
    subject: str = Field(default="")
    body: str = Field(default="")
    thread_id: str | None = None
    requires_approval: bool = True
    summary: str = Field(default="", description="Brief explanation of the email action.")


class PrioritizedTaskItem(BaseModel):
    """Single ranked task in a PrioritizedPlan."""

    task_id: str
    title: str
    impact: int = Field(ge=1, le=5)
    urgency: int = Field(ge=1, le=5)
    priority_score: float
    quadrant: Literal["Do First", "Schedule", "Delegate", "Eliminate"]
    rationale: str


class PrioritizedPlan(BaseModel):
    """Structured output from the Task Prioritization Agent."""

    ranked_tasks: list[PrioritizedTaskItem] = Field(default_factory=list)
    recommended_focus: str = ""
    summary: str = ""


class DeadlineRiskItem(BaseModel):
    """Deadline feasibility assessment for a single task."""

    task_id: str
    title: str
    due_at_iso: str
    severity: Literal["ok", "warning", "critical", "overdue"]
    slack_hours: float
    free_hours_before_due: float
    recommendation: str


class DeadlineReport(BaseModel):
    """Structured output from the Deadline Monitoring Agent."""

    items: list[DeadlineRiskItem] = Field(default_factory=list)
    at_risk_count: int = 0
    summary: str = ""
