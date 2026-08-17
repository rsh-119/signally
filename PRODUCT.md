# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Retail investors and finance-curious users researching Indian equities, plus
the builder. Confirmed intent: the product should read as credible to someone
encountering it cold, not just work for personal use — polish and clarity
matter, not only function.

## Product Purpose
Signally is a financial research agent for Indian equities. Given a stock
symbol, it runs a LangGraph agent (backed by a local Ollama model) that
fetches live fundamental/price data and produces a simulated forward-looking
projection, then streams its tool use and final report to the user in
real time over SSE.

## Positioning
Most "AI stock" tools hide their reasoning behind a spinner and present a
single verdict. Signally's mechanism is the opposite: it streams the agent's
actual tool calls (which data source it queried, when the simulation ran) as
they happen, and the report itself must keep real fetched data and the
simulated projection visibly distinct — never blurred into one undifferentiated
answer.

## Operating Context
- Single-flow usage: one symbol in, one report out. Confirmed — not a
  multi-stock comparison/history tool (at least not yet).
- Each run takes roughly 30–90 seconds end to end, because inference runs
  locally against a 27B Ollama model rather than a hosted API. This is a
  structural constraint, not a bug to hide — the UI needs to make that wait
  legible rather than pretend the tool is instant.
- Live data fetch (indianapi.in) can and does fail (auth/plan/host issues,
  rate limits) independently of the rest of the run; the simulated projection
  tool always succeeds. The report has to stay useful and honestly labeled
  even when the live half fails.

## Capabilities and Constraints
- Two agent tools: `fetch_indian_stock_data` (live GET to indianapi.in) and
  `run_lstm_price_prediction` (a deterministic simulation, explicitly not a
  trained model).
- Backend: FastAPI + LangGraph, streaming `on_tool_start` / `on_tool_end` /
  `on_chat_model_stream` events as SSE to a hand-rolled fetch+reader parser on
  the client (not native EventSource, since the endpoint is POST).
- No authentication or multi-user accounts exist yet — single shared instance,
  no login. Undecided whether that's ever needed.
- No saved run history yet (`db.py`/`cache.py` exist as unwired scaffolding).

## Brand Commitments
Product name is "Signally." No logo, palette, or other brand assets exist yet
— visual identity is undecided beyond the name itself.

## Evidence on Hand
None. No real user testimonials, case studies, or usage data exist. Sample
reports referenced in design work (e.g. for RELIANCE, HDFC, WIPRO) are real
agent output captured during testing, not fabricated marketing content — future
work must not invent testimonials, customer logos, or pricing that don't exist.

## Product Principles
1. Never blur real fetched data and simulated projections into one
   undifferentiated answer — the distinction is load-bearing, not decorative.
2. Show the agent working, don't hide it behind an opaque spinner — the tool
   calls and streaming reasoning are part of the product's credibility.
3. One symbol, one focused report — resist adding comparison/history surface
   area the product hasn't actually committed to yet.
4. Read as a credible financial tool: composed and trustworthy, not hyped or
   gamified, even while making the ~30–90s wait feel alive.
5. Degrade honestly: a failed live-data fetch is shown as a failure in the
   report, never silently dropped or disguised as success.
