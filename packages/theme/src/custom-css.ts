import postcss, { type AtRule, CssSyntaxError, type Declaration, type Rule } from 'postcss';

import {
  BLOCKED_CSS_AT_RULES,
  BLOCKED_CSS_PROPERTIES,
  CUSTOM_CSS_MAX_BYTES,
  CUSTOM_CSS_MAX_DEPTH,
  CUSTOM_CSS_MAX_RULES,
  DANGEROUS_CSS_VALUE_PATTERNS,
  EXTERNAL_CSS_RESOURCE_FUNCTIONS,
  EXTERNAL_CSS_URL_PATTERN,
  ROOT_CSS_SELECTOR_PATTERN,
  THEME_PLAYGROUND_EXCLUSION,
} from './constants';
import type { CustomCssCompileResult, CustomCssDiagnostic } from './types';

function splitSelectorList(selectorList: string): string[] {
  const parts: string[] = [];
  let current = '';
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i];

    if (quote) {
      current += ch;
      if (ch === quote && selectorList[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      if (current.trim()) {
        parts.push(current.trim());
      }
      current = '';
      continue;
    }

    current += ch;
  }

  if (current.trim()) {
    parts.push(current.trim());
  }

  return parts;
}

function normalizeCssForInspection(raw: string): string {
  // Strip CSS comments, collapse backslash-newline continuations, and decode CSS escapes per Syntax Level 3.
  const withoutComments = raw.replace(/\/\*[\s\S]*?\*\//g, '');
  const withoutContinuations = withoutComments.replace(/\\\r?\n/g, '');
  return withoutContinuations.replace(
    /\\([0-9a-fA-F]{1,6})(?:\r\n|[\t \r\n\f])?|\\([^\r\n\f])/g,
    (_match, hex: string | undefined, escapedChar: string | undefined) => {
      if (hex) {
        const codePoint = Number.parseInt(hex, 16);
        if (
          codePoint === 0 ||
          codePoint > 0x10ffff ||
          (codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return '\uFFFD';
        }
        return String.fromCodePoint(codePoint);
      }
      return escapedChar ?? '';
    }
  );
}

function stripAsciiUrlControlWhitespace(value: string): string {
  return value.replace(/[\t\n\r\f]/g, '');
}

function hasExternalResourceFunctionUrl(normalizedValue: string): boolean {
  const lower = normalizedValue.toLowerCase();
  for (const fnName of EXTERNAL_CSS_RESOURCE_FUNCTIONS) {
    let searchFrom = 0;
    while (searchFrom < lower.length) {
      const idx = lower.indexOf(fnName, searchFrom);
      if (idx === -1) break;
      searchFrom = idx + fnName.length;

      // Ensure function name is not a suffix of an identifier (e.g. "my-url(").
      const prevChar = idx > 0 ? lower[idx - 1] : '';
      if (prevChar && /[a-z0-9_-]/.test(prevChar)) continue;

      let cursor = idx + fnName.length;
      while (cursor < lower.length && /\s/.test(lower[cursor] ?? '')) cursor += 1;
      if (lower[cursor] !== '(') continue;

      // Scan balanced parentheses while respecting quoted strings.
      let depth = 0;
      let quote: '"' | "'" | null = null;
      const startArgs = cursor + 1;
      let endArgs = lower.length;
      for (let i = cursor; i < normalizedValue.length; i += 1) {
        const ch = normalizedValue[i];
        if (quote) {
          if (ch === quote && normalizedValue[i - 1] !== '\\') quote = null;
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
          continue;
        }
        if (ch === '(') depth += 1;
        else if (ch === ')') {
          depth -= 1;
          if (depth === 0) {
            endArgs = i;
            break;
          }
        }
      }

      const argsSlice = stripAsciiUrlControlWhitespace(normalizedValue.slice(startArgs, endArgs));
      if (EXTERNAL_CSS_URL_PATTERN.test(argsSlice)) {
        return true;
      }
    }
  }
  return false;
}

function findTopLevelPseudoElementIndex(selector: string): number {
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      if (ch === quote && selector[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (parenDepth === 0 && bracketDepth === 0 && ch === ':') {
      if (selector[i + 1] === ':') {
        return i;
      }
      // Legacy CSS2 single-colon pseudo-elements (:before, :after, :first-line, :first-letter)
      const rest = selector.slice(i + 1).toLowerCase();
      if (/^(?:before|after|first-line|first-letter)(?:$|[^a-z0-9_-])/.test(rest)) {
        return i;
      }
    }
  }

  return -1;
}

function protectSingleSelector(selector: string): string {
  // Strip comments before rewriting so comments containing "::" cannot hijack pseudo-element splitting.
  const trimmed = selector.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  if (!trimmed) return trimmed;
  if (ROOT_CSS_SELECTOR_PATTERN.test(trimmed)) return trimmed;

  const pseudoElementIndex = findTopLevelPseudoElementIndex(trimmed);
  if (pseudoElementIndex === 0) {
    return `${THEME_PLAYGROUND_EXCLUSION}${trimmed}`;
  }
  if (pseudoElementIndex > 0) {
    const base = trimmed.slice(0, pseudoElementIndex);
    const pseudo = trimmed.slice(pseudoElementIndex);
    return `${base}${THEME_PLAYGROUND_EXCLUSION}${pseudo}`;
  }

  return `${trimmed}${THEME_PLAYGROUND_EXCLUSION}`;
}

interface ParentChainNode {
  type?: string;
  name?: string;
  parent?: ParentChainNode;
}

function isInsideKeyframes(rule: Rule): boolean {
  let parent = rule.parent as ParentChainNode | undefined;
  while (parent) {
    if (
      parent.type === 'atrule' &&
      typeof parent.name === 'string' &&
      /keyframes$/i.test(parent.name)
    ) {
      return true;
    }
    parent = parent.parent;
  }
  return false;
}

function getNodeDepth(node: { parent?: unknown }): number {
  let depth = 0;
  let cursor = node.parent as ParentChainNode | undefined;
  while (cursor) {
    depth += 1;
    cursor = cursor.parent;
  }
  return depth;
}

function nodeRange(node: {
  source?: { start?: { line: number; column: number }; end?: { line: number; column: number } };
}) {
  return {
    line: node.source?.start?.line ?? 1,
    column: node.source?.start?.column ?? 1,
    endLine: node.source?.end?.line,
    endColumn: node.source?.end?.column,
  };
}

export function compileCustomCss(
  rawCss: string,
  options: {
    layer: 'km-server-css' | 'km-user-css';
    protectPlayground?: boolean;
    blockExternalUrls?: boolean;
  }
): CustomCssCompileResult {
  const trimmed = rawCss.trim();
  if (!trimmed) {
    return { valid: true, css: '', diagnostics: [] };
  }

  const byteLength = new TextEncoder().encode(rawCss).length;
  if (byteLength > CUSTOM_CSS_MAX_BYTES) {
    return {
      valid: false,
      css: '',
      diagnostics: [
        {
          line: 1,
          column: 1,
          severity: 'error',
          message: `Custom CSS exceeds maximum size (${CUSTOM_CSS_MAX_BYTES} bytes)`,
        },
      ],
    };
  }

  let root: ReturnType<typeof postcss.parse>;
  try {
    root = postcss.parse(rawCss);
  } catch (error) {
    if (error instanceof CssSyntaxError) {
      return {
        valid: false,
        css: '',
        diagnostics: [
          {
            line: error.line ?? 1,
            column: error.column ?? 1,
            endLine: error.endLine,
            endColumn: error.endColumn,
            severity: 'error',
            message: error.reason,
          },
        ],
      };
    }

    return {
      valid: false,
      css: '',
      diagnostics: [
        {
          line: 1,
          column: 1,
          severity: 'error',
          message: error instanceof Error ? error.message : 'Invalid CSS syntax',
        },
      ],
    };
  }

  const diagnostics: CustomCssDiagnostic[] = [];
  let ruleCount = 0;
  const protectPlayground = options.protectPlayground ?? true;
  const blockExternalUrls = options.blockExternalUrls ?? false;

  root.walkAtRules((atRule: AtRule) => {
    const rawHeader = `${atRule.name}${atRule.raws.afterName ?? ''}${atRule.params}`;
    const normalizedHeader = normalizeCssForInspection(rawHeader).trim().toLowerCase();
    const reconstructedName = normalizedHeader.match(/^[a-z-]+/)?.[0] ?? '';
    const normalizedName = normalizeCssForInspection(atRule.name).trim().toLowerCase();
    if (
      atRule.name.includes('\\') ||
      atRule.params.trimStart().startsWith('\\') ||
      BLOCKED_CSS_AT_RULES.has(normalizedName) ||
      BLOCKED_CSS_AT_RULES.has(reconstructedName)
    ) {
      diagnostics.push({
        ...nodeRange(atRule),
        severity: 'error',
        message: `@${reconstructedName || normalizedName || atRule.name} is not allowed in Custom CSS`,
      });
      atRule.remove();
      return;
    }

    const normalizedParams = normalizeCssForInspection(atRule.params);
    const compactParams = stripAsciiUrlControlWhitespace(normalizedParams);
    for (const check of DANGEROUS_CSS_VALUE_PATTERNS) {
      if (check.pattern.test(normalizedParams) || check.pattern.test(compactParams)) {
        diagnostics.push({
          ...nodeRange(atRule),
          severity: 'error',
          message: check.reason,
        });
        atRule.remove();
        return;
      }
    }

    if (blockExternalUrls && hasExternalResourceFunctionUrl(normalizedParams)) {
      diagnostics.push({
        ...nodeRange(atRule),
        severity: 'error',
        message: 'External URLs are not allowed when external URL blocking is enabled',
      });
      atRule.remove();
      return;
    }

    if (getNodeDepth(atRule) > CUSTOM_CSS_MAX_DEPTH) {
      diagnostics.push({
        ...nodeRange(atRule),
        severity: 'error',
        message: `Nesting depth exceeds limit (${CUSTOM_CSS_MAX_DEPTH})`,
      });
      atRule.remove();
    }
  });

  root.walkRules((rule: Rule) => {
    ruleCount += 1;
    if (ruleCount > CUSTOM_CSS_MAX_RULES) {
      if (ruleCount === CUSTOM_CSS_MAX_RULES + 1) {
        diagnostics.push({
          ...nodeRange(rule),
          severity: 'error',
          message: `Rule count exceeds maximum limit (${CUSTOM_CSS_MAX_RULES})`,
        });
      }
      rule.remove();
      return;
    }

    if (getNodeDepth(rule) > CUSTOM_CSS_MAX_DEPTH) {
      diagnostics.push({
        ...nodeRange(rule),
        severity: 'error',
        message: `Nesting depth exceeds limit (${CUSTOM_CSS_MAX_DEPTH})`,
      });
      rule.remove();
      return;
    }

    if (protectPlayground && !isInsideKeyframes(rule)) {
      const normalizedSelector = normalizeCssForInspection(rule.selector).toLowerCase();
      if (normalizedSelector.includes('data-theme-playground')) {
        diagnostics.push({
          ...nodeRange(rule),
          severity: 'error',
          message: 'Selectors targeting [data-theme-playground] are not allowed in Custom CSS',
        });
        rule.remove();
        return;
      }

      const selectors = splitSelectorList(rule.selector);
      rule.selector = selectors.map(protectSingleSelector).join(', ');
    }
  });

  root.walkDecls((decl: Declaration) => {
    const normalizedProp = normalizeCssForInspection(decl.prop).trim().toLowerCase();
    if (decl.prop.includes('\\') || BLOCKED_CSS_PROPERTIES.has(normalizedProp)) {
      diagnostics.push({
        ...nodeRange(decl),
        severity: 'error',
        message: `CSS property "${decl.prop}" is not allowed`,
      });
      decl.remove();
      return;
    }

    const normalizedValue = normalizeCssForInspection(decl.value);
    const compactValue = stripAsciiUrlControlWhitespace(normalizedValue);

    for (const check of DANGEROUS_CSS_VALUE_PATTERNS) {
      if (check.pattern.test(normalizedValue) || check.pattern.test(compactValue)) {
        diagnostics.push({
          ...nodeRange(decl),
          severity: 'error',
          message: check.reason,
        });
        decl.remove();
        return;
      }
    }

    if (blockExternalUrls) {
      const isCustomPropOrInitialValue =
        normalizedProp.startsWith('--') || normalizedProp === 'initial-value';
      const hasBlockedCustomPropUrl =
        isCustomPropOrInitialValue &&
        (EXTERNAL_CSS_URL_PATTERN.test(normalizedValue) ||
          EXTERNAL_CSS_URL_PATTERN.test(compactValue));

      if (hasBlockedCustomPropUrl || hasExternalResourceFunctionUrl(normalizedValue)) {
        diagnostics.push({
          ...nodeRange(decl),
          severity: 'error',
          message: 'External URLs are not allowed when external URL blocking is enabled',
        });
        decl.remove();
      }
    }
  });

  const hasErrors = diagnostics.some(item => item.severity === 'error');
  const compiledBody = root.toString().trim();

  if (hasErrors || !compiledBody) {
    return {
      valid: !hasErrors,
      css: '',
      diagnostics,
    };
  }

  return {
    valid: true,
    css: `@layer ${options.layer} {\n${compiledBody}\n}`,
    diagnostics,
  };
}
