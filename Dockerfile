# ============================================
# Build stage
# ============================================
FROM oven/bun:1-alpine AS builder
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    UPTIME_KUMA_URLS= \
    UPTIME_KUMA_BASE_URL=https://alice39s.github.io/kuma-mieru-mock \
    PAGE_ID=default,infra \
    KUMA_MIERU_EDIT_THIS_PAGE=false \
    KUMA_MIERU_SHOW_STAR_BUTTON=true \
    KUMA_MIERU_TITLE="Uptime Kuma" \
    KUMA_MIERU_DESCRIPTION="A beautiful and modern uptime monitoring dashboard" \
    KUMA_MIERU_ICON="" \
    ALLOW_EMBEDDING=false

COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
COPY apps/docs/package.json ./apps/docs/
COPY packages/core/package.json ./packages/core/
COPY packages/theme/package.json ./packages/theme/
COPY packages/tsconfig/package.json ./packages/tsconfig/

RUN bun install --frozen-lockfile --filter @kuma-mieru/web

COPY . .

RUN bun run --cwd packages/core build && \
    bun run --cwd packages/theme build && \
    bun run --cwd apps/web build && \
    mkdir -p apps/web/dist-runtime && \
    bun build --target=bun --minify apps/web/scripts/generate-config.ts --outfile apps/web/dist-runtime/generate-config.mjs && \
    bun build --target=bun --minify apps/web/scripts/generate-image-domains.ts --outfile apps/web/dist-runtime/generate-image-domains.mjs && \
    bun build --target=bun --minify apps/web/scripts/banner.ts --outfile apps/web/dist-runtime/banner.mjs && \
    bun build --target=bun --minify apps/web/server/bun-gateway.ts --outfile apps/web/dist-runtime/bun-gateway.mjs && \
    bun build --target=bun --minify apps/web/server/start-docker.ts --outfile apps/web/dist-runtime/start-docker.mjs

# ============================================
# Runtime stage (Bun + Hono Zero-Copy Gateway + Next.js Standalone)
# ============================================
FROM oven/bun:1-alpine
WORKDIR /app

ARG PORT=3000
ARG HOSTNAME="0.0.0.0"
ARG NODE_ENV=production
ARG NEXT_TELEMETRY_DISABLED=1
ARG UPTIME_KUMA_URLS=
ARG UPTIME_KUMA_BASE_URL=https://alice39s.github.io/kuma-mieru-mock
ARG PAGE_ID=default,infra
ARG KUMA_MIERU_EDIT_THIS_PAGE=false
ARG KUMA_MIERU_SHOW_STAR_BUTTON=true
ARG KUMA_MIERU_TITLE="Uptime Kuma"
ARG KUMA_MIERU_DESCRIPTION="A beautiful and modern uptime monitoring dashboard"
ARG KUMA_MIERU_ICON=
ARG ALLOW_EMBEDDING=false
ARG IS_DOCKER=true

ENV PORT=${PORT} \
    HOSTNAME=${HOSTNAME} \
    NODE_ENV=${NODE_ENV} \
    NEXT_TELEMETRY_DISABLED=${NEXT_TELEMETRY_DISABLED} \
    UPTIME_KUMA_URLS=${UPTIME_KUMA_URLS} \
    UPTIME_KUMA_BASE_URL=${UPTIME_KUMA_BASE_URL} \
    PAGE_ID=${PAGE_ID} \
    KUMA_MIERU_EDIT_THIS_PAGE=${KUMA_MIERU_EDIT_THIS_PAGE} \
    KUMA_MIERU_SHOW_STAR_BUTTON=${KUMA_MIERU_SHOW_STAR_BUTTON} \
    KUMA_MIERU_TITLE=${KUMA_MIERU_TITLE} \
    KUMA_MIERU_DESCRIPTION=${KUMA_MIERU_DESCRIPTION} \
    KUMA_MIERU_ICON=${KUMA_MIERU_ICON} \
    ALLOW_EMBEDDING=${ALLOW_EMBEDDING} \
    IS_DOCKER=${IS_DOCKER}

RUN apk add --no-cache curl dumb-init && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001 && \
    chown -R nextjs:nodejs /app

USER nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone/ ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/config ./apps/web/config
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/dist-runtime ./apps/web/dist-runtime

WORKDIR /app/apps/web

EXPOSE ${PORT}

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD curl -f http://localhost:${PORT}/api/health || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["bun", "dist-runtime/start-docker.mjs"]
