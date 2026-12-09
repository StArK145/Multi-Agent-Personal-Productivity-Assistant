import asyncio
import random
from typing import TypeVar

from langchain_core.messages import BaseMessage
from langchain_groq import ChatGroq
from pydantic import BaseModel

from app.config import get_settings

MODEL_FAST = "openai/gpt-oss-20b"
MODEL_SMART = "openai/gpt-oss-120b"

T = TypeVar("T", bound=BaseModel)


def get_fast_llm(temperature: float = 0.0) -> ChatGroq:
    """Return Groq 20B model for routing, calendar extraction, and deadline analysis."""
    settings = get_settings()
    return ChatGroq(
        model=MODEL_FAST,
        api_key=settings.GROQ_API_KEY,
        temperature=temperature,
    )


def get_smart_llm(temperature: float = 0.2) -> ChatGroq:
    """Return Groq 120B model for task prioritization and email drafting."""
    settings = get_settings()
    return ChatGroq(
        model=MODEL_SMART,
        api_key=settings.GROQ_API_KEY,
        temperature=temperature,
    )


def _extract_retry_after(exc: Exception) -> float | None:
    """Extract Retry-After header (seconds) from a 429 exception if available."""
    response = getattr(exc, "response", None)
    if response is not None:
        headers = getattr(response, "headers", None)
        if headers:
            for key, value in headers.items():
                if key.lower() == "retry-after":
                    try:
                        return max(float(value), 0.1)
                    except (TypeError, ValueError):
                        return None
    return None


def _is_retryable_groq_error(exc: Exception) -> bool:
    """Check if an exception is a 429 rate limit or transient Groq tool/JSON parse error."""
    status_code = getattr(exc, "status_code", None)
    if status_code in (400, 429):
        return True
    response = getattr(exc, "response", None)
    if response is not None and getattr(response, "status_code", None) in (400, 429):
        return True
    err_str = str(exc).lower()
    return (
        "429" in err_str
        or "rate_limit" in err_str
        or "tool_use_failed" in err_str
        or "json_validate_failed" in err_str
    )


async def invoke_structured_with_retry(
    llm: ChatGroq,
    schema: type[T],
    messages: list[BaseMessage],
    max_retries: int = 4,
    base_delay: float = 1.5,
) -> T:
    """Invoke ChatGroq with structured output, 429 backoff, and tool_use_failed fallback."""
    structured_llm = llm.with_structured_output(schema, method="json_schema")
    fallback_llm = llm.with_structured_output(schema, method="function_calling")
    last_exc: Exception | None = None

    for attempt in range(max_retries + 1):
        runner = structured_llm if attempt == 0 else fallback_llm
        try:
            return await runner.ainvoke(messages)
        except Exception as exc:
            last_exc = exc
            if attempt >= max_retries or not _is_retryable_groq_error(exc):
                raise
            retry_after = _extract_retry_after(exc)
            if retry_after is not None:
                delay = retry_after
            elif "tool_use_failed" in str(exc).lower() or "json_validate_failed" in str(exc).lower():
                delay = 0.2
            else:
                delay = base_delay * (2**attempt) + random.uniform(0.0, 0.5)
            await asyncio.sleep(delay)

    assert last_exc is not None
    raise last_exc
