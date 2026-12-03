# The FastAPI backend as one image (Render, Railway, Fly, any Docker host). The frontend is built apart (Netlify).
# Build and run locally:
#   docker build -t metamenu-api .
#   docker run --rm -p 8000:8000 -e DATABASE_URL=postgresql://... metamenu-api
# The database URL and the taxonomy come from the environment; nothing secret is baked in (.dockerignore keeps .env out).
FROM python:3.12-slim

COPY --from=ghcr.io/astral-sh/uv:0.12.3 /uv /bin/uv

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

# Dependencies first, so a code change doesn't reinstall them.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

# alembic.ini + migrations/ let `alembic upgrade head` / `alembic current` run inside the container.
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app

ENV TAXONOMY_DOMAIN="target.com" \
    TAXONOMY_ROOT="Baby Products"

# Hosts like Render pass the port in $PORT; 8000 otherwise.
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 2 --proxy-headers --forwarded-allow-ips='*'"]
