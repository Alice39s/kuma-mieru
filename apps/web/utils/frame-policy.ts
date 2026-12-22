function resolveFrameAncestors(allowEmbedding: string | undefined): string | null {
  const value = allowEmbedding?.trim();
  if (!value || value === 'false') return null;
  if (value === 'true') return "frame-ancestors 'self' *;";

  const origins = value
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
    .map(origin =>
      origin.startsWith('http://') || origin.startsWith('https://') ? origin : `https://${origin}`
    );

  return origins.length ? `frame-ancestors 'self' ${origins.join(' ')};` : null;
}

export function applyFramePolicy(headers: Headers, allowEmbedding: string | undefined): void {
  const frameAncestors = resolveFrameAncestors(allowEmbedding);
  if (!frameAncestors) {
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    headers.delete('Content-Security-Policy');
    return;
  }

  headers.delete('X-Frame-Options');
  headers.set('Content-Security-Policy', frameAncestors);
}
