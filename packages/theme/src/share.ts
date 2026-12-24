import lzString from 'lz-string';
import { parse, safeParse, summarize } from 'valibot';

const { compressToEncodedURIComponent, decompressFromEncodedURIComponent } = lzString;

import { themeConfigSchema } from './schemas';
import {
  THEME_ENV_KEYS,
  THEME_QUERY_PARAMS,
  THEME_SHARE_MAX_DECODED_CHARS,
  THEME_SHARE_MAX_ENCODED_CHARS,
} from './constants';
import type { ThemeConfig, ThemeDeploymentConfig } from './types';
import { createDefaultThemeConfig } from './defaults';

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function decodeBase64Utf8(base64: string): string | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function encodeThemeSharePayload(config: ThemeConfig): string {
  const validated = parse(themeConfigSchema, config);
  return compressToEncodedURIComponent(JSON.stringify(validated));
}

export function decodeThemeSharePayload(
  encoded: string
): { ok: true; config: ThemeConfig } | { ok: false; error: string } {
  const trimmed = encoded.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty share payload' };
  }
  if (trimmed.length > THEME_SHARE_MAX_ENCODED_CHARS) {
    return { ok: false, error: 'Shared theme payload exceeds maximum allowed size' };
  }

  const decompressed = decompressFromEncodedURIComponent(trimmed);
  if (!decompressed) {
    return { ok: false, error: 'Unable to decode shared theme link' };
  }
  if (decompressed.length > THEME_SHARE_MAX_DECODED_CHARS) {
    return { ok: false, error: 'Decoded shared theme payload exceeds maximum allowed size' };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(decompressed);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid JSON in shared theme link',
    };
  }

  const result = safeParse(themeConfigSchema, parsedJson);
  if (!result.success) {
    return {
      ok: false,
      error: summarize(result.issues),
    };
  }

  return { ok: true, config: result.output };
}

export function exportThemeJson(config: ThemeConfig): string {
  return JSON.stringify(parse(themeConfigSchema, config), null, 2);
}

export function parseThemeJson(
  raw: string
): { ok: true; config: ThemeConfig } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid JSON syntax',
    };
  }

  const result = safeParse(themeConfigSchema, parsed);
  if (!result.success) {
    return {
      ok: false,
      error: summarize(result.issues),
    };
  }

  return { ok: true, config: result.output };
}

export function buildShareUrl(currentHref: string, config: ThemeConfig): string {
  const url = new URL(currentHref);
  url.searchParams.delete(THEME_QUERY_PARAMS.safe);
  url.searchParams.set(THEME_QUERY_PARAMS.share, encodeThemeSharePayload(config));
  return url.toString();
}

function compactRecord<T extends Record<string, unknown>>(record: T): Record<string, unknown> {
  const entries = Object.entries(record).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries);
}

export function decodeEnvCustomCss(raw: string): string {
  if (!raw) return '';
  if (raw.startsWith('base64:')) {
    const decoded = decodeBase64Utf8(raw.slice('base64:'.length).trim());
    if (decoded !== null) return decoded;
  }
  return raw.replace(/\\(n|r|"|\\|\$|`)/g, (_match, seq: string) => {
    if (seq === 'n') return '\n';
    if (seq === 'r') return '\r';
    return seq;
  });
}

export function exportEnvSnippet(config: ThemeConfig): string {
  const validated = parse(themeConfigSchema, config);
  const lines = [`${THEME_ENV_KEYS.defaultTheme}=${validated.preset}`];

  if (validated.preset === 'md3') {
    // Quote hex values so dotenv parsers do not treat '#' as an inline comment.
    lines.push(`${THEME_ENV_KEYS.md3Seed}="${validated.md3.seedColor}"`);
    lines.push(`${THEME_ENV_KEYS.md3Variant}=${validated.md3.variant}`);
    if (validated.md3.contrast !== 0) {
      lines.push(`${THEME_ENV_KEYS.md3Contrast}=${validated.md3.contrast}`);
    }
    if (!validated.md3.harmonizeStatus) {
      lines.push(`${THEME_ENV_KEYS.md3HarmonizeStatus}=false`);
    }
  }

  const overrides = compactRecord(validated.overrides);
  if (Object.keys(overrides).length > 0) {
    lines.push(`${THEME_ENV_KEYS.overrides}='${JSON.stringify(overrides)}'`);
  }

  const geometry = compactRecord(validated.geometry);
  if (Object.keys(geometry).length > 0) {
    lines.push(`${THEME_ENV_KEYS.geometry}='${JSON.stringify(geometry)}'`);
  }

  if (validated.customCss.enabled && validated.customCss.code.trim()) {
    const css = validated.customCss.code.trim();
    const isSimpleSingleLine = !/[\r\n'"$`\\#]/.test(css);
    if (isSimpleSingleLine) {
      lines.push(`${THEME_ENV_KEYS.customCss}='${css}'`);
    } else {
      lines.push(`${THEME_ENV_KEYS.customCss}="base64:${encodeBase64Utf8(css)}"`);
    }
  }

  return lines.join('\n');
}

export function isThemeModifiedFromDefault(
  config: ThemeConfig,
  deployment?: Partial<ThemeDeploymentConfig>
): boolean {
  const baseline = createDefaultThemeConfig(deployment);
  return JSON.stringify(config) !== JSON.stringify(baseline);
}
