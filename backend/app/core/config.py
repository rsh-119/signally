from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central runtime configuration, loaded from the environment / .env file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # --- Ollama (local LLM) ---
    ollama_base_url: str = "http://host.docker.internal:11434"
    ollama_model: str = "qwen3.6:27b"

    # --- indianapi.in ---
    # Host is plan-dependent (stock.* = free/hobby, dev.*, analyst.* = paid
    # Growth Analyst tier, pro.*). Match this to whichever tier your key is on
    # — a key valid on one host 403s with a generic "Could not validate API
    # key" on the others, which looks identical to a bad key.
    indian_api_key: str = ""
    indian_api_base_url: str = "https://stock.indianapi.in"

    # --- Persistence ---
    database_url: str = "postgresql://signally:signally@localhost:5432/signally"
    redis_url: str = "redis://localhost:6379/0"


settings = Settings()
