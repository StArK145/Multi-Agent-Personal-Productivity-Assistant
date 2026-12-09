from typing import Annotated, Any, TypedDict

from langchain_core.messages import BaseMessage
from langgraph.graph.message import add_messages


class AgentState(TypedDict):
    """Shared state passed across the LangGraph Supervisor and specialist nodes."""

    messages: Annotated[list[BaseMessage], add_messages]
    user_id: str
    user_timezone: str
    next_agent: str
    subtask_instruction: str
    step_count: int
    calendar_result: dict[str, Any] | None
    email_draft: dict[str, Any] | None
    prioritized_plan: dict[str, Any] | None
    deadline_report: dict[str, Any] | None
    final_response: str
