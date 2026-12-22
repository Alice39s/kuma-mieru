import { createContext, runInNewContext } from 'node:vm';
import JSON5 from 'json5';
import { decodeUnicodeEscapes } from './decoder';
import { createConfigError } from './errors';
import type { PreloadData } from './types';

export function sanitizeJsonString(jsonStr: string): string {
  return jsonStr.replace(/^\s*window\.preloadData\s*=\s*/, '').replace(/;?\s*$/, '');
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

  const scriptMatch = jsonStr.match(/window\.preloadData\s*=\s*({[\s\S]*?});?\s*$/);
  if (scriptMatch?.[1]) {
    try {
      const result = executePreloadScript(`window.preloadData = ${scriptMatch[1]};`);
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
