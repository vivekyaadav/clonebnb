# One image for all Python services; compose picks the command per service.
FROM python:3.15.3-slim-trixie AS base
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_ROOT_USER_ACTION=ignore \
    PYTHONPATH=/app
WORKDIR /app
RUN useradd --uid 10001 --no-create-home app && mkdir /data && chown app:app /data
COPY requirements.txt requirements.lock ./
RUN pip install -r requirements.txt -c requirements.lock

# Test/lint image: adds pytest + ruff.
FROM base AS dev
COPY requirements-dev.txt ./
RUN pip install -r requirements-dev.txt -c requirements.lock
COPY . .
USER app

FROM base AS runtime
COPY . .
USER app
EXPOSE 8000
