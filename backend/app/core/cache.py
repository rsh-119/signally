"""Async Redis client, shared across the app for caching Indian API responses
and rate-limiting/dedup of concurrent agent runs.
"""

import redis.asyncio as redis

from app.core.config import settings

redis_client = redis.from_url(settings.redis_url, decode_responses=True)
