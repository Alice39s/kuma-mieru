import postcss, { type AtRule, CssSyntaxError, type Declaration, type Rule } from 'postcss';

import {
  BLOCKED_CSS_AT_RULES,
  BLOCKED_CSS_PROPERTIES,
  CUSTOM_CSS_MAX_BYTES,
  CUSTOM_CSS_MAX_DEPTH,
  CUSTOM_CSS_MAX_RULES,
  DANGEROUS_CSS_VALUE_PATTERNS,
  EXTERNAL_CSS_URL_PATTERN,
  ROOT_CSS_SELECTOR_PATTERN,
  THEME_PLAYGROUND_EXCLUSION,
} from '@/constants/theme';
import type { CustomCssCompileResult, CustomCssDiagnostic } from '@/types/theme';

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

function protectSingleSelector(selector: string): string {
  const trimmed = selector.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes('data-theme-playground')) return trimmed;
  if (ROOT_CSS_SELECTOR_PATTERN.test(trimmed)) return trimmed;
  if (trimmed.startsWith('::')) return trimmed;

  const pseudoElementIndex = trimmed.indexOf('::');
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
    const name = atRule.name.toLowerCase();
    if (BLOCKED_CSS_AT_RULES.has(name)) {
      diagnostics.push({
        ...nodeRange(atRule),
        severity: 'error',
        message: `@${name} is not allowed in Custom CSS`,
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
      const selectors = splitSelectorList(rule.selector);
      rule.selector = selectors.map(protectSingleSelector).join(', ');
    }
  });

  root.walkDecls((decl: Declaration) => {
    const prop = decl.prop.toLowerCase();
    if (BLOCKED_CSS_PROPERTIES.has(prop)) {
      diagnostics.push({
        ...nodeRange(decl),
        severity: 'error',
        message: `CSS property "${decl.prop}" is not allowed`,
      });
      decl.remove();
      return;
    }

    for (const check of DANGEROUS_CSS_VALUE_PATTERNS) {
      if (check.pattern.test(decl.value)) {
        diagnostics.push({
          ...nodeRange(decl),
          severity: 'error',
          message: check.reason,
        });
        decl.remove();
        return;
      }
    }

    if (blockExternalUrls && EXTERNAL_CSS_URL_PATTERN.test(decl.value)) {
      diagnostics.push({
        ...nodeRange(decl),
        severity: 'error',
        message: 'External URLs are disabled in Demo mode',
      });
      decl.remove();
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
