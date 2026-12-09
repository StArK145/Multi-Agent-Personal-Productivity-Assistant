import json

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from app.agents.llm import get_fast_llm, invoke_structured_with_retry
from app.agents.state import AgentState
from app.schemas.agent_schemas import SupervisorDecision

MAX_STEPS = 6

SUPERVISOR_SYSTEM_PROMPT = """You are the Supervisor coordinator of a Personal Productivity Assistant.
Route the user's request step-by-step to the right specialist agent, or choose FINISH once all parts of the request are satisfied.

Available agents:
- "calendar_agent": Check Google Calendar availability, free slots, conflicts, or propose/create calendar events.
- "email_agent": Read recent Gmail threads or draft/send emails.
- "task_agent": Prioritize tasks using the Eisenhower Matrix and Urgency/Impact scoring.
- "deadline_agent": Analyze task deadlines against real Google Calendar availability.
- "FINISH": All requested sub-tasks are complete and ready to synthesize for the user.

Rules:
- Specialist agents automatically fetch the user's tasks from the database, events from Google Calendar, and emails from Gmail. Route directly to the specialist without asking for raw data.
- Do NOT re-run an agent whose result is already populated unless the user asked for a follow-up.
- For multi-part requests (e.g. prioritize tasks AND schedule time for the top task), route sequentially one agent at a time.
- Keep subtask_instruction and reasoning very brief (1 sentence max)."""

SYNTHESIZER_SYSTEM_PROMPT = """You are the Synthesizer for a Personal Productivity Assistant.
Combine the specialist agent outputs into a clear, helpful, concise Markdown response for the user.
Formatting rules:
- Use proper Markdown bullet lists (`- item` on separate lines) instead of inline `•` separators.
- Format all dates and times in human-readable form (e.g., `Mon, Dec 14 at 9:00 AM`), never raw ISO-8601 strings.
- Format URLs as Markdown links (e.g., `[Open in Google Calendar](url)`).
- Only state facts, times, tasks, and statuses present in the provided results."""


class SynthesizedReply(BaseModel):
    """Structured final reply from the Synthesizer node."""

    response: str = Field(description="Clear, concise final answer for the user.")


async def supervisor_node(state: AgentState) -> dict:
    """Decide the next specialist agent or FINISH, enforcing MAX_STEPS."""
    step_count = state.get("step_count", 0)
    if step_count >= MAX_STEPS:
        return {
            "next_agent": "FINISH",
            "subtask_instruction": "Step limit reached; synthesize available results.",
            "step_count": step_count,
        }

    completed_slices = {
        "calendar_result": state.get("calendar_result") is not None,
        "email_draft": state.get("email_draft") is not None,
        "prioritized_plan": state.get("prioritized_plan") is not None,
        "deadline_report": state.get("deadline_report") is not None,
    }
    available_data = {
        k: v
        for k, v in {
            "calendar_result": state.get("calendar_result"),
            "email_draft": state.get("email_draft"),
            "prioritized_plan": state.get("prioritized_plan"),
            "deadline_report": state.get("deadline_report"),
        }.items()
        if v is not None
    }

    messages: list[BaseMessage] = [
        SystemMessage(content=SUPERVISOR_SYSTEM_PROMPT),
        *state.get("messages", [])[-6:],
        HumanMessage(
            content=(
                f"Step: {step_count + 1}/{MAX_STEPS}\n"
                f"Completed slices: {json.dumps(completed_slices)}\n"
                f"Collected results so far: {json.dumps(available_data)}"
            )
        ),
    ]

    decision = await invoke_structured_with_retry(
        get_fast_llm(), SupervisorDecision, messages
    )

    # Deterministic guard: never re-run an agent whose result is already populated in this turn
    chosen = decision.next_agent
    if chosen != "FINISH" and completed_slices.get(
        {
            "calendar_agent": "calendar_result",
            "email_agent": "email_draft",
            "task_agent": "prioritized_plan",
            "deadline_agent": "deadline_report",
        }.get(chosen, "")
    ):
        chosen = "FINISH"

    return {
        "next_agent": chosen,
        "subtask_instruction": decision.subtask_instruction,
        "step_count": step_count + 1,
    }


async def synthesizer_node(state: AgentState) -> dict:
    """Synthesize specialist outputs into a final user-facing message."""
    collected = {
        k: v
        for k, v in {
            "calendar_result": state.get("calendar_result"),
            "email_draft": state.get("email_draft"),
            "prioritized_plan": state.get("prioritized_plan"),
            "deadline_report": state.get("deadline_report"),
        }.items()
        if v is not None
    }

    messages: list[BaseMessage] = [
        SystemMessage(content=SYNTHESIZER_SYSTEM_PROMPT),
        *state.get("messages", [])[-6:],
        HumanMessage(
            content=f"Specialist Results:\n{json.dumps(collected)}"
        ),
    ]

    reply = await invoke_structured_with_retry(
        get_fast_llm(), SynthesizedReply, messages
    )
    return {
        "final_response": reply.response,
        "messages": [AIMessage(content=reply.response)],
    }
