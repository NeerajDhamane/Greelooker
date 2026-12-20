FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --workspace @greelooker/frontend
COPY frontend frontend
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_PRIVACY_CONTACT=""
ENV VITE_API_URL=/api VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID VITE_PRIVACY_CONTACT=$VITE_PRIVACY_CONTACT
RUN npm run build --workspace @greelooker/frontend

FROM caddy:2-alpine
COPY --from=build /app/frontend/dist /srv
COPY deploy/Caddyfile /etc/caddy/Caddyfile
