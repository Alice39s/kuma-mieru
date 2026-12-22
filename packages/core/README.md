# @kuma-mieru/core

Framework-agnostic TypeScript client, preload parser, and status aggregation utilities for Uptime Kuma status pages.

## Requirements

- Node.js `>= 20.0.0` or Bun `>= 1.1`
- ESM (`"type": "module"`)

## Installation

```bash
npm install @kuma-mieru/core
# or
bun add @kuma-mieru/core
```

## Usage

### Fetch a status page snapshot

```ts
import { createKumaClient } from '@kuma-mieru/core';

const client = createKumaClient({
  baseUrl: 'https://status.example.com',
  pageId: 'default',
  cacheTtlMs: 15_000,
});

const snapshot = await client.getMonitoringSnapshot();
console.log(snapshot.systemStatus, snapshot.counts);

const config = await client.getGlobalConfig();
console.log(config.config.title, config.incidents ?? []);
```

Override `baseUrl` or `pageId` per call when querying multiple status pages from one client instance:

```ts
const infra = await client.getMonitoringSnapshot({
  baseUrl: 'https://status.example.com',
  pageId: 'infra',
});
```

### Parse preload data directly from HTML

`resolvePreloadDataFromHtml` extracts status page payloads in this order:

1. `<script id="preload-data">` inner text (Uptime Kuma `> 1.18.4`)
2. `<script id="preload-data" data-json="...">` HTML-encoded attribute
3. Legacy `window.preloadData = { ... };` script block (Uptime Kuma `<= 1.18.4`)
4. `/api/status-page/<pageId>` JSON endpoint fallback

```ts
import { resolvePreloadDataFromHtml } from '@kuma-mieru/core';

const { data, source } = await resolvePreloadDataFromHtml({
  html,
  baseUrl: 'https://status.example.com',
  pageId: 'default',
});
```

## Exported API

- Client: `createKumaClient`
- Preload & JSON parsing: `resolvePreloadDataFromHtml`, `fetchPreloadDataFromApi`, `getPreloadPayload`, `extractPreloadData`, `preprocessJson`, `sanitizeJsonString`, `validatePreloadData`, `executePreloadScript`
- Data transforms & status aggregation: `buildGlobalConfig`, `processHeartbeatData`, `processMaintenanceData`, `normalizeIncidents`, `calculateMonitorStatusCounts`, `getSystemStatus`, `getMonitorStatusKey`, `getLatestHeartbeat`
- URL, time, decoding & errors: `parseStatusPageUrl`, `buildStatusPageEndpoints`, `normalizeBaseUrl`, `resolveUpstreamIconUrl`, `ensureUTCTimezone`, `decodeHtmlEntities`, `decodeUnicodeEscapes`, `classifyRequestError`, `extractHttpStatusDetails`, `createConfigError`, `createMonitorDataError`, `createApiDataError`, `isConfigError`, `isMonitorDataError`, `isApiDataError`
- Cache: `createSwrCache`

## License

[MPL-2.0](./LICENSE). Source repository: [Alice39s/kuma-mieru](https://github.com/Alice39s/kuma-mieru).
