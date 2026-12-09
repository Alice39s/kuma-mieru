import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { parse, safeParse, summarize } from 'valibot';

import {
  type ThemeConfig,
  type ThemeDeploymentConfig,
  createDefaultThemeConfig,
  themeConfigSchema,
} from '@/types/theme';

export const SHARE_QUERY_PARAM = 't';
export const SAFE_MODE_QUERY_PARAM = 'safe';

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
  url.searchParams.delete(SAFE_MODE_QUERY_PARAM);
  url.searchParams.set(SHARE_QUERY_PARAM, encodeThemeSharePayload(config));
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
  const lines = [`KUMA_MIERU_DEFAULT_THEME=${validated.preset}`];

  if (validated.preset === 'md3') {
    lines.push(`KUMA_MIERU_MD3_SEED=${validated.md3.seedColor}`);
    lines.push(`KUMA_MIERU_MD3_VARIANT=${validated.md3.variant}`);
    if (validated.md3.contrast !== 0) {
      lines.push(`KUMA_MIERU_MD3_CONTRAST=${validated.md3.contrast}`);
    }
    if (!validated.md3.harmonizeStatus) {
      lines.push('KUMA_MIERU_MD3_HARMONIZE_STATUS=false');
    }
  }

  const overrides = compactRecord(validated.overrides);
  if (Object.keys(overrides).length > 0) {
    lines.push(`KUMA_MIERU_THEME_OVERRIDES='${JSON.stringify(overrides)}'`);
  }

  const geometry = compactRecord(validated.geometry);
  if (Object.keys(geometry).length > 0) {
    lines.push(`KUMA_MIERU_THEME_GEOMETRY='${JSON.stringify(geometry)}'`);
  }

  if (validated.customCss.enabled && validated.customCss.code.trim()) {
    const escaped = validated.customCss.code
      .trim()
      .replace(/\\/g, '\\\\')
      .replace(/\$/g, '\\$')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n');
    lines.push(`KUMA_MIERU_CUSTOM_CSS="${escaped}"`);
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
