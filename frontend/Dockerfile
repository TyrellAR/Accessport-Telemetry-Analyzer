
FROM node:24.22.2-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

ENV VITE_API_BASE_URL=/api

RUN npm run build


FROM caddy:2-alpine AS runtime

RUN apk upgrade --no-cache \
    && mkdir -p /config /data \
    && chown -R 10001:10001 /config /data

COPY --from=builder /app/dist /srv
COPY --chown=0:10001 --chmod=640 Caddyfile /etc/caddy/Caddyfile

USER 10001:10001

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s \
    --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
