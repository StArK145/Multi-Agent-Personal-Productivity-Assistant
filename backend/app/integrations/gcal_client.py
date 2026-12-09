import asyncio
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build


def parse_dt(dt_str: str, tz_name: str = "Asia/Kolkata") -> datetime:
    """Parse an ISO-8601 datetime or YYYY-MM-DD date string into a tz-aware datetime."""
    tz = ZoneInfo(tz_name)
    if len(dt_str) == 10 and dt_str[4] == "-" and dt_str[7] == "-":
        d = datetime.strptime(dt_str, "%Y-%m-%d").date()
        return datetime.combine(d, time.min, tzinfo=tz)
    normalized = dt_str.replace("Z", "+00:00")
    parsed = datetime.fromisoformat(normalized)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=tz)
    return parsed.astimezone(tz)


def _list_events_sync(
    creds: Credentials,
    time_min: datetime,
    time_max: datetime,
    tz_name: str,
    max_results: int,
) -> list[dict]:
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    events_result = (
        service.events()
        .list(
            calendarId="primary",
            timeMin=time_min.isoformat(),
            timeMax=time_max.isoformat(),
            maxResults=max_results,
            singleEvents=True,
            orderBy="startTime",
        )
        .execute()
    )
    normalized: list[dict] = []
    for item in events_result.get("items", []):
        raw_start = item.get("start", {}).get("dateTime") or item.get("start", {}).get("date")
        raw_end = item.get("end", {}).get("dateTime") or item.get("end", {}).get("date")
        if not raw_start or not raw_end:
            continue
        start_dt = parse_dt(raw_start, tz_name)
        end_dt = parse_dt(raw_end, tz_name)
        normalized.append(
            {
                "id": item.get("id", ""),
                "summary": item.get("summary", "(No title)"),
                "start": start_dt.isoformat(),
                "end": end_dt.isoformat(),
                "status": item.get("status", "confirmed"),
            }
        )
    return normalized


async def list_events(
    creds: Credentials,
    time_min: datetime,
    time_max: datetime,
    tz_name: str = "Asia/Kolkata",
    max_results: int = 50,
) -> list[dict]:
    """Fetch upcoming Google Calendar events normalized to the user's timezone."""
    return await asyncio.to_thread(
        _list_events_sync, creds, time_min, time_max, tz_name, max_results
    )


def find_overlaps(
    events: list[dict],
    start: datetime,
    end: datetime,
    tz_name: str = "Asia/Kolkata",
) -> list[dict]:
    """Return events that overlap with the [start, end) window in pure Python."""
    tz = ZoneInfo(tz_name)
    target_start = start.astimezone(tz) if start.tzinfo else start.replace(tzinfo=tz)
    target_end = end.astimezone(tz) if end.tzinfo else end.replace(tzinfo=tz)

    overlaps: list[dict] = []
    for ev in events:
        if ev.get("status") == "cancelled":
            continue
        ev_start = parse_dt(ev["start"], tz_name)
        ev_end = parse_dt(ev["end"], tz_name)
        if ev_start < target_end and ev_end > target_start:
            overlaps.append(
                {
                    "id": str(ev.get("id", "")),
                    "summary": str(ev.get("summary", "(No title)")),
                    "start": ev_start.isoformat(),
                    "end": ev_end.isoformat(),
                }
            )
    return overlaps


def compute_free_slots(
    events: list[dict],
    window_start: datetime,
    window_end: datetime,
    duration_mins: int = 30,
    work_start_hour: int = 9,
    work_end_hour: int = 18,
    tz_name: str = "Asia/Kolkata",
) -> list[dict]:
    """Compute available free slots within working hours in pure Python."""
    tz = ZoneInfo(tz_name)
    win_start = (
        window_start.astimezone(tz)
        if window_start.tzinfo
        else window_start.replace(tzinfo=tz)
    )
    win_end = (
        window_end.astimezone(tz)
        if window_end.tzinfo
        else window_end.replace(tzinfo=tz)
    )
    if win_end <= win_start:
        return []

    busy_intervals: list[tuple[datetime, datetime]] = []
    for ev in events:
        if ev.get("status") == "cancelled":
            continue
        ev_start = parse_dt(ev["start"], tz_name)
        ev_end = parse_dt(ev["end"], tz_name)
        if ev_end > win_start and ev_start < win_end:
            busy_intervals.append((max(ev_start, win_start), min(ev_end, win_end)))

    busy_intervals.sort(key=lambda pair: pair[0])
    merged_busy: list[tuple[datetime, datetime]] = []
    for b_start, b_end in busy_intervals:
        if not merged_busy or b_start > merged_busy[-1][1]:
            merged_busy.append((b_start, b_end))
        else:
            merged_busy[-1] = (merged_busy[-1][0], max(merged_busy[-1][1], b_end))

    min_delta = timedelta(minutes=duration_mins)
    free_slots: list[dict] = []

    current_date = win_start.date()
    end_date = win_end.date()
    while current_date <= end_date:
        day_start = max(
            win_start,
            datetime.combine(current_date, time(work_start_hour, 0), tzinfo=tz),
        )
        day_end = min(
            win_end,
            datetime.combine(current_date, time(work_end_hour, 0), tzinfo=tz),
        )
        if day_end > day_start:
            cursor = day_start
            for b_start, b_end in merged_busy:
                if b_end <= cursor:
                    continue
                if b_start >= day_end:
                    break
                if b_start > cursor and (b_start - cursor) >= min_delta:
                    mins = int((b_start - cursor).total_seconds() // 60)
                    free_slots.append(
                        {
                            "start": cursor.isoformat(),
                            "end": b_start.isoformat(),
                            "duration_mins": str(mins),
                        }
                    )
                cursor = max(cursor, min(b_end, day_end))
            if day_end > cursor and (day_end - cursor) >= min_delta:
                mins = int((day_end - cursor).total_seconds() // 60)
                free_slots.append(
                    {
                        "start": cursor.isoformat(),
                        "end": day_end.isoformat(),
                        "duration_mins": str(mins),
                    }
                )
        current_date += timedelta(days=1)

    return free_slots


def _create_event_sync(
    creds: Credentials,
    summary: str,
    start_iso: str,
    end_iso: str,
    description: str | None,
    attendees: list[str] | None,
    tz_name: str,
) -> dict:
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    body: dict = {
        "summary": summary,
        "start": {"dateTime": start_iso, "timeZone": tz_name},
        "end": {"dateTime": end_iso, "timeZone": tz_name},
    }
    if description:
        body["description"] = description
    if attendees:
        body["attendees"] = [{"email": email} for email in attendees]

    created = service.events().insert(calendarId="primary", body=body).execute()
    return {
        "id": created.get("id"),
        "summary": created.get("summary"),
        "htmlLink": created.get("htmlLink"),
        "start": created.get("start"),
        "end": created.get("end"),
    }


async def create_event(
    creds: Credentials,
    summary: str,
    start_iso: str,
    end_iso: str,
    description: str | None = None,
    attendees: list[str] | None = None,
    tz_name: str = "Asia/Kolkata",
) -> dict:
    """Create a Google Calendar event (only call after HITL approval)."""
    return await asyncio.to_thread(
        _create_event_sync,
        creds,
        summary,
        start_iso,
        end_iso,
        description,
        attendees,
        tz_name,
    )
