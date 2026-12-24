import { safeParse, summarize } from 'valibot';

import { formatCompiledThemeCss } from './compiler';
import { CUSTOM_CSS_MAX_BYTES } from './constants';
import { compileCustomCss } from './custom-css';
import { createDefaultThemeConfig } from './defaults';
import { themeConfigSchema } from './schemas';
import type { CustomCssDiagnostic, ThemeConfig } from './types';

export const GIST_THEME_JSON_FILENAME = 'kuma-mieru-theme.json';
export const GIST_THEME_CSS_FILENAME = 'kuma-mieru-theme.css';
export const GIST_MAX_PAYLOAD_BYTES = 131_072;

const GIST_ID_PATTERN = /^[0-9a-fA-F]{16,64}$/;
const GIT_COMMIT_SHA_PATTERN = /^[0-9a-fA-F]{40}$/;
const GITHUB_GIST_API_BASE = 'https://api.github.com/gists';

export interface GistFileEntry {
  filename?: string;
  content?: string;
  truncated?: boolean;
  size?: number;
}

export interface GistApiResponse {
  id?: string;
  html_url?: string;
  files?: Record<string, GistFileEntry | undefined>;
}

export type GistFetchFn = (
  url: string,
  init?: RequestInit
) => Promise<{
  ok: boolean;
  status: number;
  statusText: string;
  json: () => Promise<unknown>;
}>;

export type GistImportResult =
  | {
      ok: true;
      config: ThemeConfig;
      gistId: string;
      gistUrl: string;
      fileName: string;
      diagnostics: CustomCssDiagnostic[];
    }
  | {
      ok: false;
      error: string;
      diagnostics?: CustomCssDiagnostic[];
    };

export type GistExportResult =
  | {
      ok: true;
      gistId: string;
      gistUrl: string;
    }
  | {
      ok: false;
      error: string;
      diagnostics?: CustomCssDiagnostic[];
    };

export interface FetchThemeFromGistOptions {
  fetchFn?: GistFetchFn;
  token?: string;
}

export interface CreateThemeGistOptions {
  token: string;
  description?: string;
  isPublic?: boolean;
  includeCompiledCss?: boolean;
  fetchFn?: GistFetchFn;
}

/**
 * Extract a validated hexadecimal GitHub Gist ID from either a raw ID or a gist.github.com URL.
 * Rejects arbitrary origins to prevent SSRF.
 */
export function parseGistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  if (GIST_ID_PATTERN.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'gist.github.com' && host !== 'gist.githubusercontent.com') {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  const rawIndex = segments.indexOf('raw');
  if (rawIndex === 1 || rawIndex === 2) {
    const candidate = segments[rawIndex - 1];
    if (candidate && GIST_ID_PATTERN.test(candidate)) {
      return candidate.toLowerCase();
    }
  }

  const first = segments[0];
  const second = segments[1];
  const firstIsHex = Boolean(first && GIST_ID_PATTERN.test(first));
  const secondIsHex = Boolean(second && GIST_ID_PATTERN.test(second));

  // Distinguish /<owner>/<gistId> (even when owner happens to be hex) from /<gistId>/<40-char-revision>.
  if (firstIsHex && secondIsHex) {
    if (
      second &&
      GIT_COMMIT_SHA_PATTERN.test(second) &&
      first &&
      !GIT_COMMIT_SHA_PATTERN.test(first)
    ) {
      return first.toLowerCase();
    }
    return second ? second.toLowerCase() : null;
  }

  if (firstIsHex && first) {
    return first.toLowerCase();
  }
  if (secondIsHex && second) {
    return second.toLowerCase();
  }

  return null;
}

/**
 * Validate a ThemeConfig and sanitize its Custom CSS through the PostCSS AST sandbox.
 * Rejects any payload containing blocked directives, scripts, external URLs, or CSS syntax errors.
 */
export function validateSafeThemeConfig(
  raw: unknown
):
  | { ok: true; config: ThemeConfig; diagnostics: CustomCssDiagnostic[] }
  | { ok: false; error: string; diagnostics?: CustomCssDiagnostic[] } {
  const parsed = safeParse(themeConfigSchema, raw);
  if (!parsed.success) {
    return { ok: false, error: summarize(parsed.issues) };
  }

  const config = parsed.output;
  if (config.customCss.code.trim()) {
    const compiled = compileCustomCss(config.customCss.code, {
      layer: 'km-user-css',
      protectPlayground: true,
      blockExternalUrls: true,
    });
    if (!compiled.valid) {
      const firstError = compiled.diagnostics.find(item => item.severity === 'error');
      return {
        ok: false,
        error: firstError?.message ?? 'Custom CSS failed security validation',
        diagnostics: compiled.diagnostics,
      };
    }

    return { ok: true, config, diagnostics: compiled.diagnostics };
  }

  return { ok: true, config, diagnostics: [] };
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/**
 * Parse a sanitized ThemeConfig from GitHub Gist file entries.
 * Only whitelisted JSON theme config fields and CSS-only files are accepted.
 */
export function parseGistThemeFiles(
  files: Record<string, GistFileEntry | undefined>
):
  | { ok: true; config: ThemeConfig; fileName: string; diagnostics: CustomCssDiagnostic[] }
  | { ok: false; error: string; diagnostics?: CustomCssDiagnostic[] } {
  const entries = Object.entries(files).filter((pair): pair is [string, GistFileEntry] =>
    Boolean(pair[1])
  );

  if (entries.length === 0) {
    return { ok: false, error: 'Gist contains no files' };
  }

  const exactJson = entries.find(([name]) => name.toLowerCase() === GIST_THEME_JSON_FILENAME);
  const anyJson = exactJson ?? entries.find(([name]) => name.toLowerCase().endsWith('.json'));

  if (anyJson) {
    const [fileName, file] = anyJson;
    if (file.truncated) {
      return { ok: false, error: `Gist file "${fileName}" exceeds inline size limits` };
    }
    const content = file.content ?? '';
    if (!content.trim()) {
      return { ok: false, error: `Gist file "${fileName}" is empty` };
    }
    if (byteLength(content) > GIST_MAX_PAYLOAD_BYTES) {
      return {
        ok: false,
        error: `Gist file "${fileName}" exceeds maximum allowed size (${GIST_MAX_PAYLOAD_BYTES} bytes)`,
      };
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(content);
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Invalid JSON in Gist theme file',
      };
    }

    const validated = validateSafeThemeConfig(rawJson);
    if (!validated.ok) {
      return validated;
    }

    return {
      ok: true,
      config: validated.config,
      fileName,
      diagnostics: validated.diagnostics,
    };
  }

  const exactCss = entries.find(([name]) => name.toLowerCase() === GIST_THEME_CSS_FILENAME);
  const anyCss = exactCss ?? entries.find(([name]) => name.toLowerCase().endsWith('.css'));

  if (anyCss) {
    const [fileName, file] = anyCss;
    if (file.truncated) {
      return { ok: false, error: `Gist file "${fileName}" exceeds inline size limits` };
    }
    const css = file.content ?? '';
    if (byteLength(css) > CUSTOM_CSS_MAX_BYTES) {
      return {
        ok: false,
        error: `Gist CSS file "${fileName}" exceeds maximum size (${CUSTOM_CSS_MAX_BYTES} bytes)`,
      };
    }

    const baseline = createDefaultThemeConfig();
    const validated = validateSafeThemeConfig({
      ...baseline,
      customCss: {
        enabled: true,
        code: css,
      },
    });
    if (!validated.ok) {
      return validated;
    }

    return {
      ok: true,
      config: validated.config,
      fileName,
      diagnostics: validated.diagnostics,
    };
  }

  return {
    ok: false,
    error: `Gist must include a ${GIST_THEME_JSON_FILENAME} or .css file`,
  };
}

export async function fetchThemeFromGist(
  input: string,
  options?: FetchThemeFromGistOptions
): Promise<GistImportResult> {
  const gistId = parseGistId(input);
  if (!gistId) {
    return {
      ok: false,
      error: 'Enter a valid GitHub Gist URL (https://gist.github.com/...) or hexadecimal Gist ID',
    };
  }

  const effectiveFetch: GistFetchFn = options?.fetchFn ?? ((url, init) => fetch(url, init));
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  const trimmedToken = options?.token?.trim();
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }

  let response: Awaited<ReturnType<GistFetchFn>>;
  try {
    response = await effectiveFetch(`${GITHUB_GIST_API_BASE}/${gistId}`, {
      method: 'GET',
      headers,
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to reach GitHub Gist API',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      error: `GitHub Gist request failed: ${response.status} ${response.statusText}`,
    };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, error: 'GitHub Gist API returned invalid JSON' };
  }

  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'GitHub Gist API returned an unexpected payload' };
  }

  const gist = body as GistApiResponse;
  if (!gist.files || typeof gist.files !== 'object') {
    return { ok: false, error: 'GitHub Gist contains no readable files' };
  }

  const parsed = parseGistThemeFiles(gist.files);
  if (!parsed.ok) {
    return parsed;
  }

  return {
    ok: true,
    config: parsed.config,
    gistId: typeof gist.id === 'string' && gist.id ? gist.id : gistId,
    gistUrl:
      typeof gist.html_url === 'string' && gist.html_url.startsWith('https://gist.github.com/')
        ? gist.html_url
        : `https://gist.github.com/${gistId}`,
    fileName: parsed.fileName,
    diagnostics: parsed.diagnostics,
  };
}

export function buildThemeGistPayload(
  config: ThemeConfig,
  options?: { description?: string; isPublic?: boolean; includeCompiledCss?: boolean }
):
  | {
      ok: true;
      payload: {
        description: string;
        public: boolean;
        files: Record<string, { content: string }>;
      };
    }
  | { ok: false; error: string; diagnostics?: CustomCssDiagnostic[] } {
  const validated = validateSafeThemeConfig(config);
  if (!validated.ok) {
    return validated;
  }

  const files: Record<string, { content: string }> = {
    [GIST_THEME_JSON_FILENAME]: {
      content: `${JSON.stringify(validated.config, null, 2)}\n`,
    },
  };

  if (options?.includeCompiledCss !== false) {
    const compiledCss = formatCompiledThemeCss(
      validated.config,
      validated.config.customCss.enabled ? validated.config.customCss.code : undefined
    );
    files[GIST_THEME_CSS_FILENAME] = {
      content: `${compiledCss}\n`,
    };
  }

  return {
    ok: true,
    payload: {
      description: options?.description?.trim() || `Kuma Mieru Theme (${validated.config.preset})`,
      public: options?.isPublic ?? false,
      files,
    },
  };
}

export async function createThemeGist(
  config: ThemeConfig,
  options: CreateThemeGistOptions
): Promise<GistExportResult> {
  const token = options.token.trim();
  if (!token) {
    return { ok: false, error: 'A GitHub Personal Access Token with gist scope is required' };
  }

  const built = buildThemeGistPayload(config, {
    description: options.description,
    isPublic: options.isPublic,
    includeCompiledCss: options.includeCompiledCss,
  });
  if (!built.ok) {
    return built;
  }

  const effectiveFetch: GistFetchFn = options.fetchFn ?? ((url, init) => fetch(url, init));

  let response: Awaited<ReturnType<GistFetchFn>>;
  try {
    response = await effectiveFetch(GITHUB_GIST_API_BASE, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(built.payload),
    });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to reach GitHub Gist API',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      error: `GitHub Gist creation failed: ${response.status} ${response.statusText}`,
    };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, error: 'GitHub Gist API returned invalid JSON' };
  }

  const gist = body as GistApiResponse;
  if (!gist || typeof gist.id !== 'string' || typeof gist.html_url !== 'string') {
    return { ok: false, error: 'GitHub Gist API response is missing id or html_url' };
  }

  return {
    ok: true,
    gistId: gist.id,
    gistUrl: gist.html_url.startsWith('https://gist.github.com/')
      ? gist.html_url
      : `https://gist.github.com/${gist.id}`,
  };
}
