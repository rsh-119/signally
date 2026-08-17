from __future__ import annotations

import random
import re
import time
from datetime import datetime, timezone

import httpx
from langchain_core.tools import tool

from app.core.config import settings

# The indianapi.in /stock response is enormous (300KB+: officer bios, full
# corporate-action history, etc.) and both tools below only need a slice of
# it. A short in-memory cache means fetch_indian_stock_data and
# get_analyst_recommendation share one HTTP call per symbol instead of two,
# and avoids re-fetching if the agent calls either tool more than once in a
# run. Not a substitute for the Redis client in core/cache.py — this is
# process-local and TTL'd purely to dedupe within a single request.
_STOCK_CACHE: dict[str, tuple[float, dict]] = {}
_CACHE_TTL_SECONDS = 60


async def _fetch_raw_stock_payload(symbol: str) -> dict:
    cached = _STOCK_CACHE.get(symbol)
    if cached and (time.monotonic() - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    url = f"{settings.indian_api_base_url}/stock"
    headers = {"X-API-Key": settings.indian_api_key}
    params = {"name": symbol}

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(url, headers=headers, params=params)
            response.raise_for_status()
            payload = response.json()
        except httpx.HTTPStatusError as exc:
            return {
                "error": f"Indian API returned {exc.response.status_code}",
                "detail": exc.response.text[:500],
            }
        except httpx.RequestError as exc:
            return {"error": f"Request to Indian API failed: {exc}"}

    _STOCK_CACHE[symbol] = (time.monotonic(), payload)
    return payload


_HTML_TAG_RE = re.compile(r"<[^>]+>")


def _strip_html(text: str | None) -> str | None:
    # indianapi.in's news headlines embed raw HTML (e.g. a <span> wrapper
    # around the ₹ symbol) — strip it so it doesn't show as literal markup in
    # the UI, and so the LLM isn't writing report copy off of tag soup.
    if not text:
        return text
    return _HTML_TAG_RE.sub("", text).strip()


@tool
async def fetch_indian_stock_data(symbol: str) -> dict:
    """Fetch live price and fundamental data for an Indian equity by ticker or
    company name (e.g. "RELIANCE", "TCS", "INFY") from the indianapi.in stock
    endpoint. Returns a curated set of fields — current price, day/year range,
    key financial metrics — or an error dict if the request fails.
    """
    payload = await _fetch_raw_stock_payload(symbol)
    if "error" in payload:
        return payload

    return {
        "companyName": payload.get("companyName"),
        "industry": payload.get("industry"),
        "currentPrice": payload.get("currentPrice"),
        "percentChange": payload.get("percentChange"),
        "yearHigh": payload.get("yearHigh"),
        "yearLow": payload.get("yearLow"),
        "keyMetrics": payload.get("keyMetrics"),
        "stockTechnicalData": payload.get("stockTechnicalData"),
    }


@tool
async def get_analyst_recommendation(symbol: str) -> dict:
    """Get analyst consensus, a risk assessment, and recent news headlines for
    an Indian equity, drawn from indianapi.in's analyst-side data (separate
    from the raw price/fundamental fields fetch_indian_stock_data returns).
    Use this alongside fetch_indian_stock_data and run_lstm_price_prediction
    to ground the report's recommendation in real third-party analyst
    opinion, not just the simulated projection. Returns an error dict if the
    request fails.
    """
    payload = await _fetch_raw_stock_payload(symbol)
    if "error" in payload:
        return payload

    recent_news = [
        {
            "headline": _strip_html(item.get("headline") or item.get("title")),
            "date": item.get("date") or item.get("publishedAt"),
        }
        for item in (payload.get("recentNews") or [])[:5]
    ]

    return {
        "analystView": payload.get("analystView"),
        "recosBar": payload.get("recosBar"),
        "riskMeter": payload.get("riskMeter"),
        "recentNews": recent_news,
    }


@tool
async def run_lstm_price_prediction(symbol: str) -> dict:
    """Run a simulated LSTM-style deep learning pass over the given Indian equity
    symbol, producing a sentiment score and a short-horizon forward price
    projection. This is a deterministic simulation (not a trained model) meant
    to stand in for a real forecasting service in the agent pipeline — any
    figures it returns must be presented to the user as simulated, not fact.
    """
    rng = random.Random(symbol)
    sentiment_score = round(rng.uniform(-1.0, 1.0), 3)
    momentum = round(rng.uniform(-0.05, 0.05), 4)
    confidence = round(rng.uniform(0.55, 0.92), 2)

    horizon_days = 5
    projected_change_pct = round(momentum * horizon_days * 100, 2)

    if sentiment_score > 0.2:
        sentiment_label = "bullish"
    elif sentiment_score < -0.2:
        sentiment_label = "bearish"
    else:
        sentiment_label = "neutral"

    return {
        "symbol": symbol,
        "model": "lstm-sim-v1",
        "as_of": datetime.now(timezone.utc).isoformat(),
        "sentiment_score": sentiment_score,
        "sentiment_label": sentiment_label,
        "confidence": confidence,
        "forward_horizon_days": horizon_days,
        "projected_change_pct": projected_change_pct,
        "disclaimer": "Simulated projection for demonstration purposes only. Not financial advice.",
    }


AGENT_TOOLS = [fetch_indian_stock_data, get_analyst_recommendation, run_lstm_price_prediction]
