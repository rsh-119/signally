from __future__ import annotations

import json

from fastapi import APIRouter
from langchain_core.messages import HumanMessage
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from app.agent.graph import agent_graph

router = APIRouter()


class AgentStreamRequest(BaseModel):
    symbol: str


def _sse_event(event: str, data: dict) -> dict:
    return {"event": event, "data": json.dumps(data, default=str)}


async def _stream_agent_events(symbol: str):
    inputs = {
        "messages": [
            HumanMessage(
                content=(
                    f"Research the Indian equity '{symbol}'. Fetch its current "
                    "data and a forward price projection, then give me a concise "
                    "markdown report."
                )
            )
        ]
    }

    try:
        async for event in agent_graph.astream_events(inputs, version="v2"):
            kind = event.get("event")

            if kind == "on_tool_start":
                yield _sse_event(
                    "on_tool_start",
                    {
                        "tool": event.get("name"),
                        "input": event.get("data", {}).get("input"),
                    },
                )

            elif kind == "on_tool_end":
                # `output` is a ToolMessage; its .content is the JSON string our
                # tools actually returned. Without unwrapping it, json.dumps'
                # default=str fallback serializes the whole ToolMessage repr
                # ("content='...' name='...' tool_call_id='...'") instead of
                # the data itself — unusable for a UI to render.
                output = event.get("data", {}).get("output")
                content = getattr(output, "content", output)
                try:
                    parsed = json.loads(content) if isinstance(content, str) else content
                except (TypeError, ValueError):
                    parsed = content

                yield _sse_event(
                    "on_tool_end",
                    {"tool": event.get("name"), "output": parsed},
                )

            elif kind == "on_chat_model_stream":
                chunk = event.get("data", {}).get("chunk")
                content = getattr(chunk, "content", "") if chunk else ""
                if content:
                    yield _sse_event("on_chat_model_stream", {"token": content})

        yield _sse_event("on_agent_end", {"symbol": symbol})

    except Exception as exc:  # noqa: BLE001 - surface failures to the SSE client instead of a bare 500
        yield _sse_event("on_agent_error", {"error": str(exc)})


@router.post("/agent/stream")
async def stream_agent(payload: AgentStreamRequest) -> EventSourceResponse:
    return EventSourceResponse(_stream_agent_events(payload.symbol))
