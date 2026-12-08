FROM oven/bun:1-alpine AS builder
WORKDIR /app

COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/web/tsconfig.json ./apps/web/tsconfig.json
RUN bun install --production --filter @kuma-mieru/web

COPY apps/web/src ./apps/web/src
RUN bun build --compile --minify --sourcemap=none apps/web/src/server.ts --outfile /app/kuma-mieru

FROM alpine:3.21
RUN apk add --no-cache libstdc++ libgcc ca-certificates && \
    adduser -D -u 1001 appuser
WORKDIR /app
COPY --from=builder --chown=appuser:appuser /app/kuma-mieru /app/kuma-mieru
USER appuser

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    ZERO_COPY_MODE=true \
    UPTIME_KUMA_URLS= \
    UPTIME_KUMA_BASE_URL=https://whimsical-sopapillas-78abba.netlify.app \
    PAGE_ID=demo \
    ALLOW_EMBEDDING=false

EXPOSE 3000
ENTRYPOINT ["/app/kuma-mieru"]
