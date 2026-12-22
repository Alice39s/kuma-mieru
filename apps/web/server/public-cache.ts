export const SHARED_API_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30',
};

export const ICON_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=600',
};

const publicPolicies = new Map([
  ['/api/config', SHARED_API_HEADERS],
  ['/api/monitor', SHARED_API_HEADERS],
  ['/api/icon', ICON_CACHE_HEADERS],
]);

export function applyNetlifyCache(method: string, path: string, response: Response): void {
  if (method !== 'GET' || (response.status !== 200 && response.status !== 304)) return;

  const policy = publicPolicies.get(path);
  const { headers } = response;
  if (!policy || headers.has('Set-Cookie')) return;
  if (headers.get('Cache-Control') !== policy['Cache-Control']) return;

  headers.set('Netlify-Vary', 'query=pageId');
  headers.set('Netlify-CDN-Cache-Control', `${policy['Cache-Control']}, durable`);
}
