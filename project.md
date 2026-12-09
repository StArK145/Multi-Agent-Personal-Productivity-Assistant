# project.md — Multi-Agent Personal Productivity Assistant

## 1. Overview
A full-stack multi-agent productivity assistant built with **FastAPI**, **LangGraph**, **Pydantic v2**, **Groq API**, **PostgreSQL**, and **Next.js (JavaScript)**.

Four specialized agents coordinated by a central Supervisor `StateGraph`:
1. **Calendar Management Agent:** Reads Google Calendar, computes free slots/conflicts in Python, proposes/creates events (HITL gated).
2. **Email Drafting Agent:** Reads recent Gmail thread context, drafts replies/follow-ups (HITL gated).
3. **Task Prioritization Agent:** Ranks tasks in PostgreSQL using Eisenhower Matrix + Urgency/Impact/Effort scoring.
4. **Deadline Monitoring Agent:** Compares upcoming task deadlines against real Google Calendar availability; runs both on-demand and via background `APScheduler` jobs.

---

## 2. Target Directory Structure
```text
productivity-assistant/
├── Agent.md
├── project.md
├── .env.example
├── .gitignore
├── backend/
│   ├── requirements.txt
│   └── app/
│       ├── main.py                  # FastAPI app + lifespan (DB, PostgresSaver, APScheduler)
│       ├── config.py                # Pydantic Settings
│       ├── db/
│       │   ├── database.py          # Async SQLAlchemy engine & session
│       │   └── models.py            # User, GoogleToken, Task, DeadlineAlert, PendingApproval
│       ├── auth/
│       │   ├── security.py          # Password hashing, JWT, Fernet encryption
│       │   └── routes.py            # /auth/register, /auth/login, /auth/me
│       ├── integrations/
│       │   ├── google_oauth.py      # /integrations/google/authorize & /callback
│       │   ├── gcal_client.py       # Google Calendar API + deterministic slot math
│       │   └── gmail_client.py      # Gmail API + HTML stripping/truncation
│       ├── schemas/
│       │   └── agent_schemas.py     # All Pydantic v2 contracts
│       ├── agents/
│       │   ├── llm.py               # ChatGroq (20b & 120b) + 429 retry wrapper
│       │   ├── state.py             # AgentState TypedDict
│       │   ├── supervisor.py        # Supervisor & Synthesizer nodes
│       │   ├── calendar_agent.py
│       │   ├── email_agent.py
│       │   ├── task_agent.py
│       │   ├── deadline_agent.py
│       │   └── graph.py             # StateGraph + PostgresSaver + interrupt()
│       ├── scheduler/
│       │   └── deadline_jobs.py     # APScheduler 2-hour scan + morning briefing
│       └── api/
│           ├── chat.py              # POST /chat, POST /chat/approve
│           ├── tasks.py             # CRUD /tasks
│           └── alerts.py            # GET /alerts, PATCH /alerts/{id}/read
└── frontend/                        # Next.js App Router (JavaScript only)
    ├── package.json
    ├── jsconfig.json
    └── src/
        ├── lib/api.js
        ├── app/
        │   ├── layout.jsx
        │   ├── login/page.jsx
        │   ├── register/page.jsx
        │   └── dashboard/page.jsx
        └── components/
            ├── ChatPanel.jsx
            ├── ApprovalCard.jsx
            ├── TaskBoard.jsx
            ├── AlertBell.jsx
            └── GoogleConnectBtn.jsx



3. Environment Variables (.env.example)
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/productivity_db
SYNC_DATABASE_URL=postgresql://user:password@localhost:5432/productivity_db
JWT_SECRET_KEY=change_me
FERNET_KEY=change_me
GROQ_API_KEY=gsk_...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:8000/integrations/google/callback
FRONTEND_URL=http://localhost:3000

4. PostgreSQL Schema
users: id (UUID PK), email (unique), password_hash, timezone (default 'Asia/Kolkata'), created_at

google_tokens: id, user_id (FK users.id, unique), encrypted_access_token, encrypted_refresh_token, expiry, scopes, updated_at

tasks: id (UUID PK), user_id (FK), title, description, due_at, estimated_mins, impact (1-5), urgency (1-5), priority_score (float), quadrant, status (todo/in_progress/done), related_email_id, created_at

deadline_alerts: id (UUID PK), user_id (FK), task_id (FK), severity (warning/critical/overdue), slack_hours (float), ai_recommendation, is_read (bool), created_at

pending_approvals: id (UUID PK), user_id (FK), thread_id, action_type (create_event/create_draft/send_email), payload_json (JSONB), status (pending/approved/rejected), created_at

checkpoints*: Managed automatically by langgraph-checkpoint-postgres.

5. LangGraph Architecture
State (AgentState): messages (add_messages), user_id, user_timezone, next_agent, subtask_instruction, step_count, calendar_result, email_draft, prioritized_plan, deadline_report, final_response.

Pydantic Contracts: SupervisorDecision, CalendarAction, EmailDraft, PrioritizedPlan, DeadlineReport.

HITL Flow:

POST /chat invokes graph with thread_id. If paused at interrupt(), saves a pending_approvals record and returns {status: "needs_approval", thread_id, approval_id, action_type, payload}.

POST /chat/approve accepts {approval_id, approved: bool, edited_payload?: dict} and resumes the graph via Command(resume=...).

6. Phased Execution Checklist
Phase 1: Backend Foundation, Auth & Google OAuth
[x] Scaffold backend/ with requirements.txt, config.py, and async SQLAlchemy setup.

[x] Create PostgreSQL models (User, GoogleToken, Task, DeadlineAlert, PendingApproval).

[x] Implement Email/Password Auth (/auth/register, /auth/login, /auth/me) with JWT.

[x] Implement /tasks CRUD endpoints.

[x] Implement Google OAuth 2.0 (/integrations/google/authorize, /integrations/google/callback) with Fernet token encryption.

[x] Add verification test endpoints to fetch real Google Calendar events and recent Gmail subjects.

Phase 2: Deterministic Clients & 4 Specialist Agents
[x] Build gcal_client.py (list events, free-slot calculator, overlap detector, create event).

[x] Build gmail_client.py (search/list threads, HTML-to-text stripper + 800-char truncator, create draft/send).

[x] Build llm.py (ChatGroq factories for openai/gpt-oss-20b and openai/gpt-oss-120b + 429 retry).

[x] Implement agent_schemas.py with all Pydantic v2 models.

[x] Implement and unit-test calendar_agent.py, email_agent.py, task_agent.py, and deadline_agent.py independently.

Phase 3: LangGraph Supervisor, HITL & Background Scheduler
[x] Build state.py, supervisor.py (Supervisor + Synthesizer), and graph.py with PostgresSaver and interrupt().

[x] Build POST /chat and POST /chat/approve endpoints.

[x] Build scheduler/deadline_jobs.py (APScheduler 2-hour scan + morning briefing with zero-waste Python pre-check) and wire into FastAPI lifespan.

[x] Build /alerts endpoints (GET /alerts, PATCH /alerts/{id}/read).

[x] End-to-end test a multi-agent chained prompt with HITL pause & resume.

Phase 4: Next.js (JavaScript) Frontend & Evaluation
[ ] Initialize frontend/ with Next.js App Router in pure JavaScript + Tailwind CSS (--js --tailwind --app --no-ts).

[ ] Build lib/api.js, /login, and /register pages.

[ ] Build /dashboard with GoogleConnectBtn, ChatPanel, ApprovalCard (editable preview + Approve/Reject), TaskBoard, and AlertBell.

[x] Create a 15-prompt evaluation script logging Routing Accuracy, Pydantic Schema Validity, and End-to-End Latency.