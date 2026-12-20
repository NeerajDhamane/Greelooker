FROM node:24-bookworm-slim AS node
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --omit=dev --workspace @greelooker/backend

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 NODE_ENV=production GL_FEEDBACK_MODEL_DIR=/models
WORKDIR /app
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /app/node_modules node_modules
COPY backend backend
COPY --from=node /app/backend/node_modules backend/node_modules
COPY ai/app ai/app
COPY ai/data/plants.json ai/data/plants.json
COPY ai/training/train_feedback.py ai/training/train_feedback.py
RUN pip install --no-cache-dir numpy==2.2.5 && useradd --system --uid 10001 greelooker && mkdir -p /models /app/ai/runs && chown -R 10001 /models /app/ai/runs
USER 10001
CMD ["node","backend/scripts/run-feedback-cycle.js","--promote","--watch","--ephemeral"]
