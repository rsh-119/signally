# Signally

A financial research agent for Indian equities. A LangGraph agent, backed by
a local Ollama model, calls three tools — live market data, real analyst
consensus, and a simulated forward projection — and streams its tool calls
and final report live to a Next.js dashboard over SSE.

## What it does

Type a symbol (e.g. `RELIANCE`, `TCS`, `HDFCBANK`) and the agent:

1. Fetches live price/fundamental data from indianapi.in
2. Pulls real analyst ratings, a risk assessment, and recent news
3. Runs a **simulated** forward price projection (clearly labeled as
   simulated — never presented as fact)
4. Writes a structured markdown report, streamed token by token as it's
   generated

Every tool call is visible as it happens — the point is to show the agent
working, not hide it behind a spinner.

## Architecture

```
signally/
├── backend/                 FastAPI + LangGraph agent service
│   └── app/
│       ├── core/             config, DB (SQLAlchemy), Redis client
│       ├── agent/             tools.py (3 tools), graph.py (LangGraph)
│       └── api/v1/           router.py — POST /api/v1/agent/stream (SSE)
├── frontend/                 Next.js 14 App Router + Tailwind + shadcn UI
│   ├── app/page.tsx           landing page
│   ├── app/dashboard/         the agent dashboard
│   └── components/
│       ├── AgentDashboard.tsx   SSE stream, live status board, report
│       └── ui/                   Card, Badge, Button, Input, ScrollArea
└── docker-compose.yml        backend, frontend, redis, postgres
```

See `DESIGN.md` for the dashboard's visual direction and `PRODUCT.md` for
product context and principles.

## Agent flow

1. Client POSTs `{"symbol": "RELIANCE"}` to `/api/v1/agent/stream`.
2. The LangGraph agent (`app/agent/graph.py`) loops: call the Ollama model
   (`qwen3.6:27b`) → if it emits tool calls, run them (`ToolNode`) → feed
   results back → repeat until the model answers without further tool calls.
3. Tools (`app/agent/tools.py`):
   - `fetch_indian_stock_data` — live price/fundamentals from indianapi.in
     (host is plan-dependent — see `INDIAN_API_BASE_URL` in `.env.example`).
   - `get_analyst_recommendation` — real analyst consensus, risk meter,
     recent news, from the same data source.
   - `run_lstm_price_prediction` — **simulated** sentiment/price projection
     (not a trained model); always presented to the user as simulated.
4. `astream_events` is filtered to `on_tool_start` / `on_tool_end` /
   `on_chat_model_stream` and re-emitted as SSE frames the frontend parses.

## Local development

```bash
# Ollama must be running on the host with the model pulled:
ollama pull qwen3.6:27b

# Backend
cd backend && pip install -r requirements.txt
uvicorn app.main:app --reload

# Frontend
cd frontend && npm install
npm run dev

# Or everything via Docker:
cp .env.example .env   # set INDIAN_API_KEY
docker compose up --build
```

Then open `http://localhost:3000` for the landing page, or
`http://localhost:3000/dashboard` to go straight to the agent.

## Conventions

- Backend config lives only in `app/core/config.py` (pydantic-settings) — no
  scattered `os.environ` reads.
- Frontend uses a hand-rolled SSE parser in `AgentDashboard.tsx` because the
  stream endpoint is POST (native `EventSource` only supports GET).
- `db.py` / `cache.py` are scaffolding for future persistence (saved reports,
  run history) — not yet wired into any endpoint.
- `.env` holds secrets (`INDIAN_API_KEY`) and is git-ignored; `.env.example`
  documents the required keys.
