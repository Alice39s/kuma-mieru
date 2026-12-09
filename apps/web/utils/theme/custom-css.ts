import postcss, { type AtRule, CssSyntaxError, type Declaration, type Rule } from 'postcss';

import type { CustomCssCompileResult, CustomCssDiagnostic } from '@/types/theme';

export const CUSTOM_CSS_MAX_BYTES = 32_768;
export const CUSTOM_CSS_MAX_RULES = 500;
export const CUSTOM_CSS_MAX_DEPTH = 10;

const BLOCKED_AT_RULES = new Set(['import', 'charset', 'namespace']);

const DANGEROUS_VALUE_PATTERNS: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  { pattern: /javascript\s*:/i, reason: 'javascript: URLs are not allowed in Custom CSS' },
  { pattern: /vbscript\s*:/i, reason: 'vbscript: URLs are not allowed in Custom CSS' },
  {
    pattern: /data\s*:\s*text\/html/i,
    reason: 'data:text/html URLs are not allowed in Custom CSS',
  },
  { pattern: /expression\s*\(/i, reason: 'Legacy CSS expression() is not allowed' },
  { pattern: /-moz-binding\s*:/i, reason: 'Legacy -moz-binding is not allowed' },
];

const BLOCKED_PROPERTIES = new Set(['behavior', '-moz-binding']);

const PLAYGROUND_EXCLUSION = ':not([data-theme-playground]):not([data-theme-playground] *)';

const ROOT_SELECTOR_PATTERN = /^(?::root|html|body)(?:$|[.#[:\s>+~])/;

export interface CustomCssSnippet {
  id: string;
  labelKey: string;
  code: string;
}

export const CUSTOM_CSS_SNIPPETS: readonly CustomCssSnippet[] = [
  {
    id: 'glass-cards',
    labelKey: 'playground.snippets.glassCards',
    code: `/* Translucent monitor cards */
.km-monitor-card {
  background-color: hsl(var(--km-surface-card) / 0.78);
  backdrop-filter: blur(12px);
}`,
  },
  {
    id: 'pill-bars',
    labelKey: 'playground.snippets.pillBars',
    code: `/* Taller rounded heartbeat bars */
.km-status-block {
  height: 18px;
  border-radius: 9999px;
}`,
  },
  {
    id: 'compact-header',
    labelKey: 'playground.snippets.compactHeader',
    code: `/* Tighter spacing on status groups */
.km-group-section {
  gap: 0.75rem;
}`,
  },
  {
    id: 'hide-footer',
    labelKey: 'playground.snippets.hideFooter',
    code: `/* Minimal footer hide */
footer {
  display: none;
}`,
  },
];

export const CUSTOM_CSS_COMPLETION_TOKENS: readonly string[] = [
  '--heroui-background',
  '--heroui-foreground',
  '--heroui-content1',
  '--heroui-content2',
  '--heroui-content3',
  '--heroui-content4',
  '--heroui-divider',
  '--heroui-primary',
  '--heroui-secondary',
  '--heroui-success',
  '--heroui-warning',
  '--heroui-danger',
  '--heroui-radius-small',
  '--heroui-radius-medium',
  '--heroui-radius-large',
  '--km-surface-page',
  '--km-surface-card',
  '--km-surface-elevated',
  '--km-surface-popover',
  '--km-text-primary',
  '--km-text-muted',
  '--km-border-subtle',
  '--km-accent',
  '--km-status-up',
  '--km-status-down',
  '--km-status-pending',
  '--km-status-maintenance',
  '--km-status-unknown',
  '--km-radius-card',
  '--km-radius-control',
  '--km-card-border-width',
  '--km-card-shadow',
  '--md-sys-color-primary',
  '--md-sys-color-surface',
  '--md-sys-color-surface-container-low',
  '--md-sys-color-surface-container',
  '--md-sys-color-surface-container-high',
  '--md-sys-color-outline-variant',
];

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
  if (ROOT_SELECTOR_PATTERN.test(trimmed)) return trimmed;
  if (trimmed.startsWith('::')) return trimmed;

  const pseudoElementIndex = trimmed.indexOf('::');
  if (pseudoElementIndex > 0) {
    const base = trimmed.slice(0, pseudoElementIndex);
    const pseudo = trimmed.slice(pseudoElementIndex);
    return `${base}${PLAYGROUND_EXCLUSION}${pseudo}`;
  }

  return `${trimmed}${PLAYGROUND_EXCLUSION}`;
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

  root.walkAtRules((atRule: AtRule) => {
    const name = atRule.name.toLowerCase();
    if (BLOCKED_AT_RULES.has(name)) {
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
    if (BLOCKED_PROPERTIES.has(prop)) {
      diagnostics.push({
        ...nodeRange(decl),
        severity: 'error',
        message: `CSS property "${decl.prop}" is not allowed`,
      });
      decl.remove();
      return;
    }

    for (const check of DANGEROUS_VALUE_PATTERNS) {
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
