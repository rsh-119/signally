# Signally

A financial agent platform for Indian equities. A LangGraph agent, backed by a
local Ollama model, uses tools to pull live data and a simulated forward
projection for a given stock, streaming its reasoning and final report to a
Next.js dashboard over SSE.

## Architecture

```
signally/
├── backend/                 FastAPI + LangGraph agent service
│   └── app/
│       ├── core/            config, DB (SQLAlchemy), Redis client
│       ├── agent/           tools.py (data fetch + sim prediction), graph.py (LangGraph)
│       └── api/v1/          router.py — POST /api/v1/agent/stream (SSE)
├── frontend/                Next.js 14 App Router + Tailwind + shadcn UI
│   └── components/
│       ├── AgentDashboard.tsx   reads the SSE stream, renders live status + report
│       └── ui/                  Card, Badge, Button, Input, ScrollArea
└── docker-compose.yml        backend, frontend, redis, postgres
```

## Agent flow

1. Client POSTs `{"symbol": "RELIANCE"}` to `/api/v1/agent/stream`.
2. The LangGraph agent (`app/agent/graph.py`) loops: call the Ollama model
   (`qwen3.6:27b`) → if it emits tool calls, run them (`ToolNode`) → feed
   results back → repeat until the model answers without further tool calls.
3. Tools (`app/agent/tools.py`):
   - `fetch_indian_stock_data` — live GET to `stock.indianapi.in/stock` (host
     is plan-dependent — see `INDIAN_API_BASE_URL` in `.env.example`).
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

## Conventions

- Backend config lives only in `app/core/config.py` (pydantic-settings) — no
  scattered `os.environ` reads.
- Frontend uses a hand-rolled SSE parser in `AgentDashboard.tsx` because the
  stream endpoint is POST (native `EventSource` only supports GET).
- `db.py` / `cache.py` are scaffolding for future persistence (saved reports,
  run history) — not yet wired into any endpoint.
- `.env` holds secrets (`INDIAN_API_KEY`) and is git-ignored; `.env.example`
  documents the required keys.
