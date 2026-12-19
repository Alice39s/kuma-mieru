---
'@kuma-mieru/web': patch
---

Read gzip and Brotli responses from Uptime Kuma. By default, request uncompressed data if decoding exceeds 16 MiB. Set `REQUEST_MAX_RESPONSE_BYTES` to limit page and heartbeat response sizes. Netlify caches public status responses by page ID. Set `KUMA_MIERU_SHOW_NETLIFY_BADGE=true` to show a footer link.
