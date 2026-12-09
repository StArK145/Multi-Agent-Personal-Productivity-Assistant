# FlowAgent — Multi-Agent Personal Productivity Assistant

A full-stack, Human-in-the-Loop (HITL) multi-agent productivity assistant built with **FastAPI**, **LangGraph**, **Pydantic v2**, **Groq API**, **PostgreSQL**, and **Next.js (App Router,JavaScript + Tailwind CSS)**.

---

## 1. Architecture & Core Features

### Multi-Agent LangGraph Supervisor
A central Supervisor `StateGraph` (`backend/app/agents/graph.py`) coordinates four specialist agents with PostgreSQL-backed checkpointing (`PostgresSaver` + a Windows `ProactorEventLoop`-safe async bridge):

1. **Calendar Management Agent (`calendar_agent.py`)**
   - Fetches Google Calendar events and computes free slots & overlaps in pure Python (`gcal_client.py`) before calling `openai/gpt-oss-20b`.
   - Event creation (`create_event`) is gated by LangGraph `interrupt()`.
2. **Email Drafting Agent (`email_agent.py`)**
   - Reads recent Gmail threads with HTML stripped and bodies truncated to 800 characters (`gmail_client.py`), then drafts replies or new emails using `openai/gpt-oss-120b`.
   - Draft creation (`create_draft`) and sending (`send_email`) are gated by LangGraph `interrupt()`.
3. **Task Prioritization Agent (`task_agent.py`)**
   - Computes deterministic Eisenhower Matrix baselines (`compute_eisenhower_metrics`) and ranks open tasks using `openai/gpt-oss-120b`, persisting `priority_score` and `quadrant` (`Do First`, `Schedule`, `Delegate`, `Eliminate`) to PostgreSQL.
4. **Deadline Monitoring Agent (`deadline_agent.py`)**
   - Compares open task deadlines against real Google Calendar free time in pure Python (`evaluate_deadlines_deterministic`).
   - Uses a zero-waste policy: skips Groq completely when all tasks have sufficient slack, invoking `openai/gpt-oss-20b` only for `overdue`, `critical` (`< 2h` slack), or `warning` (`< 8h` slack) tasks.

### Safety, Reliability & Performance Guardrails
- **Human-in-the-Loop (HITL):** External write actions pause at `interrupt()`, persist a `PendingApproval` record in PostgreSQL, and resume via `POST /chat/approve` (`Command(resume=...)`) with optional user edits.
- **Loop Prevention:** `MAX_STEPS = 6` in `supervisor_node`, deterministic guard preventing an already-populated agent from re-running in the same turn, and LangGraph `recursion_limit = 25`.
- **Groq Resilience:** `invoke_structured_with_retry()` (`llm.py`) uses native `json_schema` with automatic fallback to `function_calling` and exponential backoff respecting `Retry-After` headers on `429` rate limits.
- **Background Scheduler:** `APScheduler` (`AsyncIOScheduler` in `deadline_jobs.py`) runs a 2-hour deadline scan and an 08:00 AM morning briefing using deterministic pre-checks first.
- **Encrypted Credentials:** User passwords use Argon2 (`argon2-cffi`); Google OAuth `access_token` and `refresh_token` are encrypted at rest with Fernet (`cryptography.fernet`).
- **Optimistic UI:** Frontend task toggles, creation, deletion, and alert dismissals update React state immediately and roll back only on API failure.

---

## 2. Project Structure

```text
assistant/
├── .env.example
├── .gitignore
├── README.md
├── backend/
│   ├── requirements.txt
│   └── app/
│       ├── main.py                      # FastAPI app + lifespan (DB, PostgresSaver, APScheduler)
│       ├── config.py                    # Pydantic Settings (.env loader)
│       ├── db/
│       │   ├── database.py              # Async SQLAlchemy engine & session
│       │   └── models.py                # User, GoogleToken, Task, DeadlineAlert, PendingApproval
│       ├── auth/
│       │   ├── security.py              # Argon2, PyJWT, Fernet encryption, get_current_user
│       │   └── routes.py                # /auth/register, /auth/login, /auth/me
│       ├── integrations/
│       │   ├── google_oauth.py          # /integrations/google/authorize, /callback, /status
│       │   ├── gcal_client.py           # Google Calendar API + deterministic slot/overlap math
│       │   └── gmail_client.py          # Gmail API + BeautifulSoup HTML stripper (800-char cap)
│       ├── schemas/
│       │   └── agent_schemas.py         # Pydantic v2 contracts
│       ├── agents/
│       │   ├── llm.py                   # ChatGroq 20B/120B factories + 429/schema retry
│       │   ├── state.py                 # AgentState TypedDict
│       │   ├── supervisor.py            # SupervisorDecision router & Synthesizer
│       │   ├── calendar_agent.py
│       │   ├── email_agent.py
│       │   ├── task_agent.py
│       │   ├── deadline_agent.py
│       │   └── graph.py                 # StateGraph + PostgresSaver + interrupt()
│       ├── scheduler/
│       │   └── deadline_jobs.py         # APScheduler 2h scan & 08:00 AM morning briefing
│       └── api/
│           ├── chat.py                  # POST /chat, POST /chat/approve
│           ├── tasks.py                 # CRUD /tasks
│           └── alerts.py                # GET /alerts, PATCH /alerts/{id}/read
└── frontend/                            # Next.js 15 App Router (pure JavaScript + Tailwind)
    ├── package.json
    ├── jsconfig.json
    └── src/
        ├── lib/
        │   ├── api.js                   # Fetch wrapper & API functions
        │   └── dates.js                 # Human-readable date & datetime-local helpers
        ├── app/
        │   ├── layout.jsx
        │   ├── page.jsx
        │   ├── login/page.jsx
        │   ├── register/page.jsx
        │   └── dashboard/page.jsx
        └── components/
            ├── SidebarNav.jsx
            ├── ProductivitySummary.jsx
            ├── TaskBoard.jsx
            ├── ChatPanel.jsx
            ├── ApprovalCard.jsx
            ├── FormattedMessage.jsx
            ├── AlertBell.jsx
            ├── GoogleConnectBtn.jsx
            └── LoadingScreen.jsx
```

---

## 3. Setup & Local Usage Guide

### Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL (local or hosted, e.g. Supabase Session Pooler on port `5432`)
- A [Groq API Key](https://console.groq.com/)
- A Google Cloud Project with **Google Calendar API** and **Gmail API** enabled + an OAuth 2.0 Web Client

### Step 1: Configure `.env`
Copy `.env.example` to `.env` in the repository root and fill in your values:

```env
DATABASE_URL=postgresql+asyncpg://user:password@host:5432/postgres?ssl=require
SYNC_DATABASE_URL=postgresql://user:password@host:5432/postgres?sslmode=require
JWT_SECRET_KEY=<generate-below>
FERNET_KEY=<generate-below>
GROQ_API_KEY=gsk_...
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/integrations/google/callback
FRONTEND_URL=http://localhost:3000
```

Generate `JWT_SECRET_KEY` and `FERNET_KEY` with Python:
```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

In Google Cloud Console → **Credentials**, add `http://localhost:8000/integrations/google/callback` to **Authorized redirect URIs**, and add your email under **Test users** on the OAuth consent screen.

### Step 2: Run the Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```
On startup, `init_db()` creates `users`, `google_tokens`, `tasks`, `deadline_alerts`, and `pending_approvals`, and `init_graph()` creates LangGraph's `checkpoints*` tables. Swagger docs are available at `http://localhost:8000/docs`.

### Step 3: Run the Frontend
In a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`:
1. Register an account (select your timezone, e.g. `Asia/Kolkata`).
2. Click **Connect Google** in the sidebar to authorize Calendar and Gmail access.
3. Add tasks on the **Task Board** or use the **Quick-Action Pills** / **AI Chatbot** (`Prioritize`, `Free Slots`, `Inbox`, `Deadlines`).
4. When scheduling an event or drafting an email, edit the proposed fields in the **Approval Card** and click **Approve & Execute** or **Reject**.

---

## 4. API Reference

| Method & Path | Auth | Description |
|---|---|---|
| `GET /health` | Public | Health check (`{"status": "ok"}`) |
| `POST /auth/register` | Public | Register user, returns JWT + user profile |
| `POST /auth/login` | Public | Authenticate user, returns JWT + user profile |
| `GET /auth/me` | Bearer | Current user profile & `google_connected` flag |
| `GET /tasks` | Bearer | List tasks (optional `?status=todo\|in_progress\|done`) |
| `POST /tasks` | Bearer | Create a task |
| `PATCH /tasks/{task_id}` | Bearer | Partial update on a task |
| `DELETE /tasks/{task_id}` | Bearer | Delete a task |
| `GET /integrations/google/authorize` | Bearer | Returns Google OAuth consent URL |
| `GET /integrations/google/callback` | OAuth | Exchanges code, encrypts tokens, redirects to `/dashboard` |
| `GET /integrations/google/status` | Bearer | Check Google OAuth connection & scopes |
| `POST /chat` | Bearer | Run Supervisor `StateGraph`; returns `completed` or `needs_approval` |
| `POST /chat/approve` | Bearer | Approve/reject `approval_id` with optional `edited_payload` |
| `GET /alerts` | Bearer | List deadline alerts (optional `?unread_only=true`) |
| `PATCH /alerts/{alert_id}/read` | Bearer | Mark a deadline alert as read |

---

## 5. How to Reuse & Extend This Code

### Reuse Individual Modules in Other Projects
- **Groq Structured Output + 429 Retry (`backend/app/agents/llm.py`):** Copy `get_fast_llm`, `get_smart_llm`, and `invoke_structured_with_retry` into any LangChain/LangGraph project for automatic `json_schema` → `function_calling` fallback and `Retry-After`-aware backoff.
- **Deterministic Calendar Math (`backend/app/integrations/gcal_client.py`):** `compute_free_slots()`, `find_overlaps()`, and `parse_dt()` are pure Python (`zoneinfo`) and work with any list of `{start, end}` event dicts.
- **Token-Safe HTML Email Stripping (`backend/app/integrations/gmail_client.py`):** `strip_html_and_truncate()` strips `<script>`/`<style>`/`<head>` tags and caps bodies cleanly for LLM context windows.
- **Auth & Token Encryption (`backend/app/auth/security.py`):** Drop-in Argon2 password hashing, PyJWT bearer auth (`get_current_user`), and Fernet encrypt/decrypt helpers for storing third-party OAuth tokens.

### Add a New Specialist Agent
1. Define its Pydantic v2 output contract in `backend/app/schemas/agent_schemas.py` and add the agent name to `SupervisorDecision.next_agent`.
2. Add a state slice (e.g. `notes_result: dict[str, Any] | None`) to `AgentState` in `backend/app/agents/state.py` and initialize it to `None` in `backend/app/api/chat.py`.
3. Create `backend/app/agents/notes_agent.py` calling `invoke_structured_with_retry(...)`.
4. Register the node and conditional edge in `backend/app/agents/graph.py`, and add it to `SUPERVISOR_SYSTEM_PROMPT` + the deterministic duplicate-run guard in `backend/app/agents/supervisor.py`.
5. If the agent performs an external write, wrap the write in `interrupt({"action_type": "...", "payload": ...})` inside `graph.py` and add a form section in `frontend/src/components/ApprovalCard.jsx`.

---
