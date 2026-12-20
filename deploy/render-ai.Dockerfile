FROM node:24-bookworm-slim AS node
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --omit=dev --workspace @greelooker/backend

FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /service
COPY ai/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --system --uid 10001 greelooker && mkdir /models && chown 10001 /models
ENV NODE_ENV=production GL_FEEDBACK_MODEL_DIR=/models
WORKDIR /app/ai
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /app/node_modules /app/node_modules
COPY backend /app/backend
COPY --from=node /app/backend/node_modules /app/backend/node_modules
COPY ai/app app/
COPY ai/data/plants.json data/plants.json
COPY ai/training/train_feedback.py training/train_feedback.py
COPY deploy/render-ai.py /app/render-ai.py
RUN mkdir -p /app/ai/runs && chown -R 10001 /app/ai/runs
EXPOSE 8000
CMD ["python","/app/render-ai.py"]
