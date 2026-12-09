# Agent.md — Engineering Rules & Guardrails

## 1. Project Identity
You are building a **Multi-Agent Personal Productivity Assistant** from scratch.
Before writing code, read `project.md` completely to understand the architecture, schemas, and current phase.

## 2. Strict Stack Constraints
- **Backend:** Python 3.11+, FastAPI (async), SQLAlchemy 2.0 (async) + `asyncpg`, PostgreSQL, LangGraph (`StateGraph`), LangChain, Pydantic v2, `APScheduler` (`AsyncIOScheduler`).
- **Frontend:** Next.js (App Router) in **pure JavaScript (`.js`, `.jsx`)** with Tailwind CSS.
  - **NO TypeScript:** Do not create `.ts`, `.tsx`, or `tsconfig.json` files. Use `jsconfig.json`.
- **LLM Provider:** Groq API (free tier) via `langchain-groq` (`ChatGroq`).
  - Use `openai/gpt-oss-20b` for the Supervisor router, Calendar extraction, and Deadline analysis.
  - Use `openai/gpt-oss-120b` for Task Prioritization and Email Drafting.
  - Do not use local LLMs (Ollama) or paid OpenAI/Anthropic APIs.
- **Auth & Integrations:**
  - App auth: Simple email + password (`passlib[bcrypt]` or `argon2-cffi` + JWT).
  - Live APIs: Google Calendar API and Gmail API via per-user OAuth 2.0. Encrypt `access_token` and `refresh_token` at rest using `cryptography.fernet`.

## 3. Multi-Agent & Groq Free-Tier Guardrails
- **Deterministic Python First:** Perform all timezone conversions, calendar overlap math, free-slot calculations, and Gmail HTML-to-plain-text stripping in pure Python before calling an LLM.
- **Token Hygiene:** Truncate email bodies to ~800 characters and pass only the relevant state slice + last 4–6 messages to worker agents to stay under Groq's 8,000 TPM limit.
- **Structured Outputs:** Every LLM call must use `.with_structured_output(PydanticModel)`.
- **429 Handling:** Wrap `ChatGroq` calls with exponential backoff that respects `retry-after` headers.
- **Loop Prevention:** Enforce `step_count` in `AgentState` (cap at 6 steps) and a LangGraph `recursion_limit`.
- **Human-in-the-Loop (HITL):** Use LangGraph `interrupt()` before any external write action (`create_event`, `create_draft`, `send_email`). Do not execute external writes without explicit user approval.
- **Zero-Waste Scheduler:** Background deadline jobs must run deterministic Python checks first and invoke Groq only when a task is overdue or has `slack_hours < 2`.

## 4. Workflow & Verification Rules
1. **Work Phase-by-Phase:** Only implement the currently requested phase from `project.md`. Do not jump ahead.
2. **Verify Before Moving On:** After writing code for a phase, run syntax checks, start the server/app, or run unit tests to confirm it works.
3. **Update `project.md`:** Check off completed tasks (`[x]`) in `project.md` after verifying them.
4. **No Hardcoded Secrets:** Load all keys and credentials via `pydantic-settings` from `.env` and keep `.env.example` updated.
5. **Clean Modularity:** Keep routes thin; put business logic in services/integrations and LangGraph logic in `backend/app/agents/`.