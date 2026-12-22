const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&nbsp;': ' ',
  '&copy;': '©',
  '&reg;': '®',
  '&trade;': '™',
  '&mdash;': '—',
  '&ndash;': '–',
  '&hellip;': '…',
  '&laquo;': '«',
  '&raquo;': '»',
};

const ESCAPE_CHARS: Record<string, string> = {
  n: '\n',
  r: '\r',
  t: '\t',
  '\\': '\\',
};

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(?:quot|apos|amp|lt|gt|#39|#x27|#(\d+)|#x([0-9a-fA-F]+));/g, match => {
    switch (match) {
      case '&quot;':
        return '"';
      case '&apos;':
      case '&#39;':
      case '&#x27;':
        return "'";
      case '&amp;':
        return '&';
      case '&lt;':
        return '<';
      case '&gt;':
        return '>';
      default: {
        const decimalMatch = match.match(/^&#(\d+);$/);
        if (decimalMatch?.[1]) {
          const codePoint = Number.parseInt(decimalMatch[1], 10);
          return Number.isNaN(codePoint) ? match : String.fromCodePoint(codePoint);
        }

        const hexMatch = match.match(/^&#x([0-9a-fA-F]+);$/);
        if (hexMatch?.[1]) {
          const codePoint = Number.parseInt(hexMatch[1], 16);
          return Number.isNaN(codePoint) ? match : String.fromCodePoint(codePoint);
        }

        return match;
      }
    }
  });
}

/**
 * Recursively decode escape sequences and HTML entities in parsed preload values.
 */
export function decodeUnicodeEscapes(value: unknown): unknown {
  if (typeof value === 'string') {
    let result = value
      .replace(/\\([nrt\\])/g, (_, char: string) => ESCAPE_CHARS[char] ?? char)
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16))
      )
      .replace(/\\\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
        String.fromCharCode(Number.parseInt(hex, 16))
      );

    for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
      result = result.replaceAll(entity, char);
    }

    result = result.replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCharCode(Number.parseInt(dec, 10))
    );

    result = result.replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    );

    return result;
  }

  if (Array.isArray(value)) {
    return value.map(decodeUnicodeEscapes);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, decodeUnicodeEscapes(v)])
    );
  }

  return value;
}
