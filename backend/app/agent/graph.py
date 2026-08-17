from __future__ import annotations

from typing import Literal

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_ollama import ChatOllama
from langgraph.graph import END, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode
from typing_extensions import Annotated, TypedDict

from app.agent.tools import AGENT_TOOLS
from app.core.config import settings

SYSTEM_PROMPT = """You are Signally, a financial research agent for Indian equities.

Before answering, call all three tools for the requested symbol:
fetch_indian_stock_data (live price/fundamentals), get_analyst_recommendation
(real analyst consensus, risk meter, recent news), and run_lstm_price_prediction
(a simulated projection). Clearly label the simulated projection as simulated —
never present it as fact or blend it with the real analyst data.

Write the final report in markdown with exactly these sections, in this order,
using level-2 headings (##): Overview, Live Market Data, Analyst Consensus,
Simulated Projection, Recommendation Summary. Use a markdown table for numeric
data wherever there are 3+ related figures (price/metrics, analyst counts,
projection numbers) rather than prose sentences — the report renders as a
scannable dashboard, not an essay. If a tool failed or returned an error, say
so plainly in its section instead of omitting the section. Keep the
Recommendation Summary to 2-3 sentences that weigh the real analyst consensus
against the simulated projection, explicit that the latter is simulated."""


class AgentState(TypedDict):
    messages: Annotated[list, add_messages]


def build_llm() -> ChatOllama:
    """Fresh ChatOllama client per call — cheap, and keeps the graph stateless
    between invocations so config changes (e.g. model swap) take effect live.
    """
    return ChatOllama(
        base_url=settings.ollama_base_url,
        model=settings.ollama_model,
        temperature=0.2,
    ).bind_tools(AGENT_TOOLS)


async def call_model(state: AgentState, config: RunnableConfig) -> AgentState:
    # The node must accept `config` and forward it into the nested ainvoke —
    # that's how LangGraph's tracing callbacks reach the inner chat-model run.
    # Without it, astream_events can't see the run at all (zero on_chat_model_*
    # events), even though the same call streams fine outside the graph.
    messages = state["messages"]
    if not messages or not isinstance(messages[0], SystemMessage):
        messages = [SystemMessage(content=SYSTEM_PROMPT), *messages]

    response = await build_llm().ainvoke(messages, config)
    return {"messages": [response]}


def should_continue(state: AgentState) -> Literal["tools", "__end__"]:
    last_message = state["messages"][-1]
    if getattr(last_message, "tool_calls", None):
        return "tools"
    return END


def build_graph():
    """Cyclical agent <-> tools graph: the model calls tools, tool results are
    appended back to the message history, and the model is re-invoked until it
    responds without further tool calls.
    """
    graph = StateGraph(AgentState)
    graph.add_node("agent", call_model)
    graph.add_node("tools", ToolNode(AGENT_TOOLS))

    graph.set_entry_point("agent")
    graph.add_conditional_edges("agent", should_continue, {"tools": "tools", END: END})
    graph.add_edge("tools", "agent")

    return graph.compile()


agent_graph = build_graph()
