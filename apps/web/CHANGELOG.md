# @kuma-mieru/web

## 1.8.2

### Patch Changes

- Show service health in the browser tab and on the status page with eight polar bear icons. The overview counts monitors in the displayed state. Maintenance, retries and missing heartbeats have distinct states. A custom site icon returns when all checks pass.
- Source builds require Node.js 26.15.1 or later in the 26.x line. Use Bun 1.5.0 and run `bun install --frozen-lockfile` before building.
- Read gzip and Brotli responses from Uptime Kuma. By default, request uncompressed data if decoding exceeds 16 MiB. Set `REQUEST_MAX_RESPONSE_BYTES` to limit page and heartbeat response sizes. Netlify caches public status responses by page ID. Set `KUMA_MIERU_SHOW_NETLIFY_BADGE=true` to show a footer link.
