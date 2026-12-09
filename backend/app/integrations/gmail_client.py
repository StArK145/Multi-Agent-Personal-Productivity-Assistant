import asyncio
import base64
import re
from email.message import EmailMessage

from bs4 import BeautifulSoup
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

MAX_EMAIL_BODY_CHARS = 800


def strip_html_and_truncate(
    raw_content: str, max_chars: int = MAX_EMAIL_BODY_CHARS
) -> str:
    """Strip HTML tags, collapse whitespace, and truncate to max_chars."""
    if not raw_content:
        return ""
    soup = BeautifulSoup(raw_content, "html.parser")
    for tag in soup(["script", "style", "head"]):
        tag.decompose()
    text = soup.get_text(separator=" ")
    cleaned = re.sub(r"\s+", " ", text).strip()
    if len(cleaned) <= max_chars:
        return cleaned
    return cleaned[: max_chars - 3].rstrip() + "..."


def _decode_base64url(data: str) -> str:
    if not data:
        return ""
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded.encode("utf-8")).decode(
        "utf-8", errors="replace"
    )


def _extract_body_from_payload(payload: dict) -> str:
    """Extract plain text (preferred) or stripped HTML from a Gmail message payload."""
    mime_type = payload.get("mimeType", "")
    body_data = payload.get("body", {}).get("data")
    if body_data and mime_type in ("text/plain", "text/html"):
        return strip_html_and_truncate(_decode_base64url(body_data))

    parts = payload.get("parts", [])
    plain_candidate = ""
    html_candidate = ""
    for part in parts:
        part_mime = part.get("mimeType", "")
        if part_mime == "text/plain" and part.get("body", {}).get("data"):
            plain_candidate = _decode_base64url(part["body"]["data"])
            break
        if part_mime == "text/html" and part.get("body", {}).get("data"):
            html_candidate = _decode_base64url(part["body"]["data"])
        elif part.get("parts"):
            nested = _extract_body_from_payload(part)
            if nested:
                return nested

    if plain_candidate:
        return strip_html_and_truncate(plain_candidate)
    if html_candidate:
        return strip_html_and_truncate(html_candidate)
    if body_data:
        return strip_html_and_truncate(_decode_base64url(body_data))
    return ""


def _parse_headers(payload: dict) -> dict[str, str]:
    return {
        h["name"].lower(): h["value"]
        for h in payload.get("headers", [])
        if "name" in h and "value" in h
    }


def _list_threads_sync(
    creds: Credentials, query: str, max_results: int
) -> list[dict]:
    service = build("gmail", "v1", credentials=creds, cache_discovery=False)
    params: dict = {"userId": "me", "maxResults": max_results}
    if query:
        params["q"] = query

    thread_list = service.users().threads().list(**params).execute()
    threads = thread_list.get("threads", [])
    results: list[dict] = []

    for th in threads:
        detail = (
            service.users()
            .threads()
            .get(userId="me", id=th["id"], format="full")
            .execute()
        )
        messages = detail.get("messages", [])
        if not messages:
            continue
        latest = messages[-1]
        payload = latest.get("payload", {})
        headers = _parse_headers(payload)
        body_preview = _extract_body_from_payload(payload) or strip_html_and_truncate(
            latest.get("snippet", "")
        )
        results.append(
            {
                "thread_id": th["id"],
                "subject": headers.get("subject", "(No subject)"),
                "from": headers.get("from", ""),
                "date": headers.get("date", ""),
                "message_count": len(messages),
                "body_preview": body_preview,
            }
        )
    return results


async def list_threads(
    creds: Credentials,
    query: str = "",
    max_results: int = 5,
) -> list[dict]:
    """Search or list recent Gmail threads with bodies stripped & truncated to 800 chars."""
    return await asyncio.to_thread(_list_threads_sync, creds, query, max_results)


def _get_thread_context_sync(
    creds: Credentials, thread_id: str, max_messages: int
) -> dict:
    service = build("gmail", "v1", credentials=creds, cache_discovery=False)
    detail = (
        service.users()
        .threads()
        .get(userId="me", id=thread_id, format="full")
        .execute()
    )
    messages = detail.get("messages", [])[-max_messages:]
    parsed_msgs: list[dict] = []
    subject = "(No subject)"
    for msg in messages:
        payload = msg.get("payload", {})
        headers = _parse_headers(payload)
        if "subject" in headers:
            subject = headers["subject"]
        parsed_msgs.append(
            {
                "id": msg.get("id", ""),
                "from": headers.get("from", ""),
                "to": headers.get("to", ""),
                "date": headers.get("date", ""),
                "body": _extract_body_from_payload(payload),
            }
        )
    return {
        "thread_id": thread_id,
        "subject": subject,
        "messages": parsed_msgs,
    }


async def get_thread_context(
    creds: Credentials,
    thread_id: str,
    max_messages: int = 4,
) -> dict:
    """Fetch the last N messages of a Gmail thread with 800-char truncated bodies."""
    return await asyncio.to_thread(
        _get_thread_context_sync, creds, thread_id, max_messages
    )


def _build_raw_message(
    to: str, subject: str, body: str, thread_id: str | None = None
) -> dict:
    msg = EmailMessage()
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body)
    encoded = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")
    payload: dict = {"raw": encoded}
    if thread_id:
        payload["threadId"] = thread_id
    return payload


def _create_draft_sync(
    creds: Credentials, to: str, subject: str, body: str, thread_id: str | None
) -> dict:
    service = build("gmail", "v1", credentials=creds, cache_discovery=False)
    raw_msg = _build_raw_message(to, subject, body, thread_id)
    draft = (
        service.users()
        .drafts()
        .create(userId="me", body={"message": raw_msg})
        .execute()
    )
    return {"id": draft.get("id"), "message_id": draft.get("message", {}).get("id")}


async def create_draft(
    creds: Credentials,
    to: str,
    subject: str,
    body: str,
    thread_id: str | None = None,
) -> dict:
    """Create a Gmail draft (only call after HITL approval)."""
    return await asyncio.to_thread(_create_draft_sync, creds, to, subject, body, thread_id)


def _send_email_sync(
    creds: Credentials, to: str, subject: str, body: str, thread_id: str | None
) -> dict:
    service = build("gmail", "v1", credentials=creds, cache_discovery=False)
    raw_msg = _build_raw_message(to, subject, body, thread_id)
    sent = service.users().messages().send(userId="me", body=raw_msg).execute()
    return {"id": sent.get("id"), "threadId": sent.get("threadId")}


async def send_email(
    creds: Credentials,
    to: str,
    subject: str,
    body: str,
    thread_id: str | None = None,
) -> dict:
    """Send an email via Gmail (only call after HITL approval)."""
    return await asyncio.to_thread(_send_email_sync, creds, to, subject, body, thread_id)
