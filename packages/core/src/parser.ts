import { createContext, runInNewContext } from 'node:vm';
import JSON5 from 'json5';
import { decodeUnicodeEscapes } from './decoder';
import { createConfigError } from './errors';
import type { PreloadData } from './types';

export function sanitizeJsonString(jsonStr: string): string {
  let cleaned = jsonStr.trim();

  if (cleaned.startsWith('window.preloadData')) {
    const rest = cleaned.slice('window.preloadData'.length).trimStart();
    if (rest.startsWith('=')) {
      cleaned = rest.slice(1).trimStart();
    }
  }

  while (cleaned.endsWith(';')) {
    cleaned = cleaned.slice(0, -1).trimEnd();
  }

  return cleaned;
}

/**
 * Extract the object literal assigned to `window.preloadData = { ... }` in linear time.
 */
export function extractLegacyWindowPreloadObject(source: string): string | null {
  let searchFrom = 0;

  while (searchFrom < source.length) {
    const markerIndex = source.indexOf('window.preloadData', searchFrom);
    if (markerIndex === -1) {
      return null;
    }

    let i = markerIndex + 'window.preloadData'.length;
    while (i < source.length && /\s/.test(source[i] ?? '')) {
      i += 1;
    }

    if (source[i] !== '=') {
      searchFrom = i;
      continue;
    }

    i += 1;
    while (i < source.length && /\s/.test(source[i] ?? '')) {
      i += 1;
    }

    if (source[i] !== '{') {
      searchFrom = i;
      continue;
    }

    const start = i;
    let depth = 0;
    let quote: string | null = null;
    let escaped = false;

    for (let j = start; j < source.length; j += 1) {
      const ch = source[j] ?? '';

      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }

      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
        continue;
      }

      if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          return source.slice(start, j + 1);
        }
      }
    }

    return null;
  }

  return null;
}

export function validatePreloadData(data: unknown): data is PreloadData {
  if (!data || typeof data !== 'object') {
    return false;
  }

  const preloadData = data as Partial<PreloadData>;

  if (!preloadData.config || typeof preloadData.config !== 'object') {
    return false;
  }

  const requiredConfigFields = ['slug', 'title', 'description', 'theme', 'published'];
  for (const field of requiredConfigFields) {
    if (!(field in preloadData.config)) {
      return false;
    }
  }

  if (!Array.isArray(preloadData.publicGroupList)) {
    return false;
  }

  return true;
}

/**
 * Evaluate a legacy `window.preloadData = ...` snippet inside an isolated VM context.
 */
export function executePreloadScript(script: string): unknown {
  const sandbox: { window: Record<string, unknown> } = { window: {} };

  runInNewContext(script, createContext(sandbox));

  if ('preloadData' in sandbox.window && sandbox.window.preloadData) {
    return sandbox.window.preloadData;
  }

  throw new Error("Can't find window.preloadData");
}

export function preprocessJson(str: string): string {
  const processed = sanitizeJsonString(str).trim();

  try {
    return JSON.stringify(JSON5.parse(processed));
  } catch {
    return processed;
  }
}

export function extractPreloadData(jsonStr: string): PreloadData {
  try {
    const scriptWithContext = `window.preloadData = ${jsonStr};`;
    const result = executePreloadScript(scriptWithContext);

    if (validatePreloadData(result)) {
      return result;
    }
  } catch {
    // Continue to regex/JSON5 strategies.
  }

  const legacyObject = extractLegacyWindowPreloadObject(jsonStr);
  if (legacyObject) {
    try {
      const result = executePreloadScript(`window.preloadData = ${legacyObject};`);
      if (validatePreloadData(result)) {
        return result;
      }
    } catch {
      // Continue to JSON/JSON5 strategies.
    }
  }

  try {
    const processedJson = preprocessJson(jsonStr);

    try {
      const parsed: unknown = JSON.parse(processedJson);
      if (validatePreloadData(parsed)) {
        return parsed;
      }
    } catch {
      const decodedData = decodeUnicodeEscapes(JSON5.parse(processedJson));
      if (validatePreloadData(decodedData)) {
        return decodedData;
      }
    }
  } catch {
    // Fall through to structured ConfigError below.
  }

  throw createConfigError(`All parsing methods failed\nCleaned data: ${jsonStr.slice(0, 200)}...`);
}
