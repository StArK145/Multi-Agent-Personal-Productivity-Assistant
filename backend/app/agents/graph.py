import asyncio
import sys
from collections.abc import AsyncIterator
from typing import Any
from uuid import UUID

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import interrupt
from psycopg_pool import AsyncConnectionPool, ConnectionPool

from app.agents.calendar_agent import run_calendar_agent
from app.agents.deadline_agent import run_deadline_agent
from app.agents.email_agent import run_email_agent
from app.agents.state import AgentState
from app.agents.supervisor import supervisor_node, synthesizer_node
from app.agents.task_agent import run_task_agent
from app.config import get_settings
from app.db.database import AsyncSessionLocal
from app.integrations import gcal_client, gmail_client
from app.integrations.google_oauth import get_google_credentials


class _AsyncBridgePostgresSaver(PostgresSaver):
    """Async-compatible wrapper around sync PostgresSaver for Windows ProactorEventLoop."""

    async def aget_tuple(self, config):  # type: ignore[override]
        return await asyncio.to_thread(self.get_tuple, config)

    async def alist(  # type: ignore[override]
        self, config, *, filter=None, before=None, limit=None
    ) -> AsyncIterator[Any]:
        items = await asyncio.to_thread(
            lambda: list(self.list(config, filter=filter, before=before, limit=limit))
        )
        for item in items:
            yield item

    async def aput(self, config, checkpoint, metadata, new_versions):  # type: ignore[override]
        return await asyncio.to_thread(
            self.put, config, checkpoint, metadata, new_versions
        )

    async def aput_writes(self, config, writes, task_id, task_path=""):  # type: ignore[override]
        return await asyncio.to_thread(
            self.put_writes, config, writes, task_id, task_path
        )


async def calendar_node(state: AgentState) -> dict:
    """Run Calendar Agent and gate create_event behind LangGraph interrupt()."""
    user_id = UUID(state["user_id"])
    tz_name = state.get("user_timezone", "Asia/Kolkata")
    instruction = state.get("subtask_instruction", "")
    recent = state.get("messages", [])[-6:]

    async with AsyncSessionLocal() as db:
        action = await run_calendar_agent(
            instruction=instruction,
            user_id=user_id,
            user_timezone=tz_name,
            db=db,
            recent_messages=recent,
        )

    payload = action.model_dump()
    if action.requires_approval:
        decision = interrupt({"action_type": "create_event", "payload": payload})
        if isinstance(decision, dict) and decision.get("approved"):
            merged = {**payload, **(decision.get("edited_payload") or {})}
            async with AsyncSessionLocal() as db:
                creds = await get_google_credentials(user_id, db)
                created = await gcal_client.create_event(
                    creds,
                    summary=merged["summary"],
                    start_iso=merged["start_iso"],
                    end_iso=merged["end_iso"],
                    description=merged.get("description"),
                    attendees=merged.get("attendees") or None,
                    tz_name=tz_name,
                )
            return {"calendar_result": {**merged, "status": "executed", "event": created}}
        return {"calendar_result": {**payload, "status": "rejected"}}

    return {"calendar_result": payload}


async def email_node(state: AgentState) -> dict:
    """Run Email Agent and gate create_draft / send_email behind LangGraph interrupt()."""
    user_id = UUID(state["user_id"])
    instruction = state.get("subtask_instruction", "")
    recent = state.get("messages", [])[-6:]

    async with AsyncSessionLocal() as db:
        draft = await run_email_agent(
            instruction=instruction,
            user_id=user_id,
            db=db,
            recent_messages=recent,
        )

    payload = draft.model_dump()
    if draft.requires_approval and draft.action in ("create_draft", "send_email"):
        decision = interrupt({"action_type": draft.action, "payload": payload})
        if isinstance(decision, dict) and decision.get("approved"):
            merged = {**payload, **(decision.get("edited_payload") or {})}
            async with AsyncSessionLocal() as db:
                creds = await get_google_credentials(user_id, db)
                if merged.get("action") == "send_email":
                    res = await gmail_client.send_email(
                        creds,
                        to=merged["to"],
                        subject=merged["subject"],
                        body=merged["body"],
                        thread_id=merged.get("thread_id"),
                    )
                else:
                    res = await gmail_client.create_draft(
                        creds,
                        to=merged["to"],
                        subject=merged["subject"],
                        body=merged["body"],
                        thread_id=merged.get("thread_id"),
                    )
            return {"email_draft": {**merged, "status": "executed", "result": res}}
        return {"email_draft": {**payload, "status": "rejected"}}

    return {"email_draft": payload}


async def task_node(state: AgentState) -> dict:
    """Run Task Prioritization Agent."""
    user_id = UUID(state["user_id"])
    tz_name = state.get("user_timezone", "Asia/Kolkata")
    instruction = state.get("subtask_instruction", "")
    recent = state.get("messages", [])[-6:]

    async with AsyncSessionLocal() as db:
        plan = await run_task_agent(
            instruction=instruction,
            user_id=user_id,
            user_timezone=tz_name,
            db=db,
            recent_messages=recent,
        )
    return {"prioritized_plan": plan.model_dump()}


async def deadline_node(state: AgentState) -> dict:
    """Run Deadline Monitoring Agent."""
    user_id = UUID(state["user_id"])
    tz_name = state.get("user_timezone", "Asia/Kolkata")
    instruction = state.get("subtask_instruction", "")
    recent = state.get("messages", [])[-6:]

    async with AsyncSessionLocal() as db:
        report = await run_deadline_agent(
            instruction=instruction,
            user_id=user_id,
            user_timezone=tz_name,
            db=db,
            recent_messages=recent,
        )
    return {"deadline_report": report.model_dump()}


def _route_from_supervisor(state: AgentState) -> str:
    nxt = state.get("next_agent", "FINISH")
    if nxt in ("calendar_agent", "email_agent", "task_agent", "deadline_agent"):
        return nxt
    return "synthesizer"


def build_state_graph(checkpointer: BaseCheckpointSaver | None = None) -> CompiledStateGraph:
    """Assemble and compile the multi-agent Supervisor StateGraph."""
    builder = StateGraph(AgentState)
    builder.add_node("supervisor", supervisor_node)
    builder.add_node("calendar_agent", calendar_node)
    builder.add_node("email_agent", email_node)
    builder.add_node("task_agent", task_node)
    builder.add_node("deadline_agent", deadline_node)
    builder.add_node("synthesizer", synthesizer_node)

    builder.add_edge(START, "supervisor")
    builder.add_conditional_edges(
        "supervisor",
        _route_from_supervisor,
        {
            "calendar_agent": "calendar_agent",
            "email_agent": "email_agent",
            "task_agent": "task_agent",
            "deadline_agent": "deadline_agent",
            "synthesizer": "synthesizer",
        },
    )
    builder.add_edge("calendar_agent", "supervisor")
    builder.add_edge("email_agent", "supervisor")
    builder.add_edge("task_agent", "supervisor")
    builder.add_edge("deadline_agent", "supervisor")
    builder.add_edge("synthesizer", END)

    return builder.compile(checkpointer=checkpointer)


_pool: Any = None
_compiled_graph: CompiledStateGraph | None = None


async def init_graph() -> CompiledStateGraph:
    """Initialize PostgresSaver checkpointer tables and compile the global graph."""
    global _pool, _compiled_graph
    settings = get_settings()
    conninfo = settings.SYNC_DATABASE_URL

    is_win_proactor = sys.platform == "win32" and isinstance(
        asyncio.get_running_loop(), asyncio.ProactorEventLoop
    )
    pool_kwargs = {"autocommit": True, "prepare_threshold": 0}

    if is_win_proactor:
        _pool = ConnectionPool(conninfo=conninfo, min_size=1, max_size=5, kwargs=pool_kwargs)
        checkpointer = _AsyncBridgePostgresSaver(_pool)
        await asyncio.to_thread(checkpointer.setup)
    else:
        _pool = AsyncConnectionPool(
            conninfo=conninfo, min_size=1, max_size=5, open=False, kwargs=pool_kwargs
        )
        await _pool.open()
        checkpointer = AsyncPostgresSaver(_pool)
        await checkpointer.setup()

    _compiled_graph = build_state_graph(checkpointer=checkpointer)
    return _compiled_graph


async def close_graph() -> None:
    """Close the Postgres checkpointer connection pool."""
    global _pool, _compiled_graph
    if _pool is not None:
        if isinstance(_pool, AsyncConnectionPool):
            await _pool.close()
        else:
            await asyncio.to_thread(_pool.close)
        _pool = None
    _compiled_graph = None


def get_graph() -> CompiledStateGraph:
    """Return the compiled global StateGraph."""
    if _compiled_graph is None:
        raise RuntimeError("LangGraph has not been initialized yet.")
    return _compiled_graph
