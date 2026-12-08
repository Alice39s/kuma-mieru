export const API_CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300';
export const NO_STORE_CACHE_CONTROL = 'no-store';
export const ICON_CACHE_CONTROL = 'public, max-age=86400, stale-while-revalidate=604800';

export function buildSecurityHeaders(allowEmbedding: string): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-XSS-Protection': '1; mode=block',
  };

  const trimmed = allowEmbedding.trim();
  const lower = trimmed.toLowerCase();

  if (!trimmed || lower === 'false') {
    headers['X-Frame-Options'] = 'DENY';
    headers['Content-Security-Policy'] = "frame-ancestors 'none'";
    return headers;
  }

  if (lower === 'true') {
    return headers;
  }

  const origins = trimmed
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
    .map(item => (/^https?:\/\//i.test(item) ? item : `https://${item}`));

  if (origins.length > 0) {
    headers['Content-Security-Policy'] = `frame-ancestors 'self' ${origins.join(' ')}`;
  }

  return headers;
}

export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) {
    return escapeHtml(trimmed);
  }
  return '#';
}

export function renderSafeMarkdown(markdown: string): string {
  if (!markdown) return '';
  const escaped = escapeHtml(markdown);
  const codeBlocks: string[] = [];

  const withPlaceholders = escaped.replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, code: string) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre class="km-code"><code>${code.trimEnd()}</code></pre>`);
    return `@@CODE_${idx}@@`;
  });

  const formatted = withPlaceholders
    .replace(/^###\s+(.+)$/gm, '<h4>$1</h4>')
    .replace(/^##\s+(.+)$/gm, '<h3>$1</h3>')
    .replace(/^#\s+(.+)$/gm, '<h2>$1</h2>')
    .replace(/`([^`]+)`/g, '<code class="km-inline-code">$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      (_, text: string, href: string) =>
        `<a href="${sanitizeUrl(href)}" target="_blank" rel="noopener noreferrer nofollow">${text}</a>`
    )
    .replace(/\n{2,}/g, '</p><p>')
    .replace(/\n/g, '<br>');

  const restored = formatted.replace(/@@CODE_(\d+)@@/g, (_, idx: string) => {
    return codeBlocks[Number(idx)] ?? '';
  });

  return `<p>${restored}</p>`;
}
