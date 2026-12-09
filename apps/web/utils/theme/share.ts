import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { parse, safeParse, summarize } from 'valibot';

import { themeConfigSchema } from '@/config/theme-schemas';
import { THEME_ENV_KEYS, THEME_QUERY_PARAMS } from '@/constants/theme';
import type { ThemeConfig, ThemeDeploymentConfig } from '@/types/theme';
import { createDefaultThemeConfig } from './defaults';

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

  const decompressed = decompressFromEncodedURIComponent(trimmed);
  if (!decompressed) {
    return { ok: false, error: 'Unable to decode shared theme link' };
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
  return raw.replace(/\\(n|r|"|\\|\$)/g, (_match, seq: string) => {
    if (seq === 'n') return '\n';
    if (seq === 'r') return '\r';
    return seq;
  });
}

export function exportEnvSnippet(config: ThemeConfig): string {
  const validated = parse(themeConfigSchema, config);
  const lines = [`${THEME_ENV_KEYS.defaultTheme}=${validated.preset}`];

  if (validated.preset === 'md3') {
    lines.push(`${THEME_ENV_KEYS.md3Seed}=${validated.md3.seedColor}`);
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
    const escaped = validated.customCss.code
      .trim()
      .replace(/\\/g, '\\\\')
      .replace(/\$/g, '\\$')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n');
    lines.push(`${THEME_ENV_KEYS.customCss}="${escaped}"`);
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
