import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { getLocaleDirection, locales } from '../apps/web/utils/i18n/config';

export interface LayoutViolation {
  readonly kind: string;
  readonly detail: string;
}

export const WEB_LOCALE_KEYS = locales.map(entry => entry.key);

export function getDocsLocaleKeys(): string[] {
  const i18nFile = path.resolve(process.cwd(), 'apps/docs/lib/i18n.ts');
  const source = readFileSync(i18nFile, 'utf8');
  const match = source.match(/languages:\s*\[([^\]]+)\]/);
  if (!match) {
    throw new Error(`Unable to parse docs locales from ${i18nFile}`);
  }

  return Array.from(match[1].matchAll(/'([^']+)'/g), item => item[1]);
}

export async function collectLayoutViolations(
  page: Page,
  expectedLocale?: string
): Promise<LayoutViolation[]> {
  const expectedDir = expectedLocale ? getLocaleDirection(expectedLocale) : null;

  return page.evaluate(
    ({ dirToCheck, localeToCheck }) => {
      const violations: Array<{ kind: string; detail: string }> = [];
      const vw = window.innerWidth;

      if (localeToCheck) {
        const actualLang = (document.documentElement.getAttribute('lang') || '').toLowerCase();
        const expectedLower = localeToCheck.toLowerCase();
        const langMatches = expectedLower.includes('-')
          ? actualLang === expectedLower
          : actualLang === expectedLower || actualLang.startsWith(`${expectedLower}-`);
        if (!langMatches) {
          violations.push({
            kind: 'lang-mismatch',
            detail: `expected html[lang] matching "${localeToCheck}", got "${actualLang}"`,
          });
        }
      }

      if (dirToCheck) {
        const actualDir = document.documentElement.getAttribute('dir') || 'ltr';
        if (actualDir !== dirToCheck) {
          violations.push({
            kind: 'dir-mismatch',
            detail: `expected html[dir="${dirToCheck}"], got "${actualDir}"`,
          });
        }
      }

      const docScrollWidth = document.documentElement.scrollWidth;
      if (docScrollWidth > vw + 1) {
        violations.push({
          kind: 'horizontal-overflow',
          detail: `document.documentElement.scrollWidth=${docScrollWidth} > innerWidth=${vw}`,
        });
      }

      const describe = (el: Element): string => {
        const tag = el.tagName.toLowerCase();
        const role = el.getAttribute('role');
        const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 48);
        return `${tag}${role ? `[role=${role}]` : ''}("${text}")`;
      };

      const isVisible = (el: Element): boolean => {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };

      const hasHorizontalScrollAncestor = (el: Element): boolean => {
        let current = el.parentElement;
        while (current && current !== document.body) {
          const overflowX = window.getComputedStyle(current).overflowX;
          if (overflowX === 'auto' || overflowX === 'scroll') {
            return true;
          }
          current = current.parentElement;
        }
        return false;
      };

      const selectors = [
        'header',
        '[role="tablist"]',
        '[role="tab"]',
        '.km-status-banner',
        '.km-monitor-card',
        '.km-surface-panel',
        '.km-control-pill',
      ];

      for (const sel of selectors) {
        for (const el of Array.from(document.querySelectorAll(sel))) {
          if (!isVisible(el)) continue;
          if (hasHorizontalScrollAncestor(el)) continue;

          const rect = el.getBoundingClientRect();
          if (rect.right > vw + 2) {
            violations.push({
              kind: 'right-edge-overflow',
              detail: `${describe(el)} right=${Math.round(rect.right)} > vw=${vw}`,
            });
          }
          if (rect.left < -2) {
            violations.push({
              kind: 'left-edge-overflow',
              detail: `${describe(el)} left=${Math.round(rect.left)} < 0`,
            });
          }
        }
      }

      for (const list of Array.from(document.querySelectorAll('[role="tablist"]'))) {
        if (!isVisible(list)) continue;
        const listStyle = window.getComputedStyle(list);
        const isScrollableList = listStyle.overflowX === 'auto' || listStyle.overflowX === 'scroll';
        const listRect = list.getBoundingClientRect();
        const tabs = Array.from(list.querySelectorAll('[role="tab"]')).filter(isVisible);

        for (let i = 0; i < tabs.length; i += 1) {
          const currentRect = tabs[i].getBoundingClientRect();
          if (
            !isScrollableList &&
            (currentRect.right > listRect.right + 2 || currentRect.left < listRect.left - 2)
          ) {
            violations.push({
              kind: 'tab-overflows-tablist',
              detail: `${describe(tabs[i])} [${Math.round(currentRect.left)},${Math.round(currentRect.right)}] outside tablist [${Math.round(listRect.left)},${Math.round(listRect.right)}]`,
            });
          }
          if (currentRect.height > 44) {
            violations.push({
              kind: 'tab-multiline-wrap',
              detail: `${describe(tabs[i])} height=${Math.round(currentRect.height)}px`,
            });
          }
          if (i > 0) {
            const prevRect = tabs[i - 1].getBoundingClientRect();
            const overlapX =
              Math.min(prevRect.right, currentRect.right) -
              Math.max(prevRect.left, currentRect.left);
            const overlapY =
              Math.min(prevRect.bottom, currentRect.bottom) -
              Math.max(prevRect.top, currentRect.top);
            if (overlapX > 2 && overlapY > 2) {
              violations.push({
                kind: 'tab-overlap',
                detail: `${describe(tabs[i - 1])} overlaps ${describe(tabs[i])}`,
              });
            }
          }
        }
      }

      for (const card of Array.from(document.querySelectorAll('.km-monitor-card'))) {
        if (!isVisible(card)) continue;
        const cardRect = card.getBoundingClientRect();
        for (const child of Array.from(
          card.querySelectorAll('h3, [role="tablist"], .hide-ping-stats')
        )) {
          if (!isVisible(child)) continue;
          const rect = child.getBoundingClientRect();
          if (rect.right > cardRect.right + 2 || rect.left < cardRect.left - 2) {
            violations.push({
              kind: 'card-child-overflow',
              detail: `${describe(child)} [${Math.round(rect.left)},${Math.round(rect.right)}] outside card [${Math.round(cardRect.left)},${Math.round(cardRect.right)}]`,
            });
          }
        }
      }

      const isRtl = document.documentElement.getAttribute('dir') === 'rtl';
      for (const row of Array.from(
        document.querySelectorAll(
          '.km-monitor-card .flex.flex-wrap.w-full.items-center.justify-between'
        )
      )) {
        if (!isVisible(row)) continue;
        const children = Array.from(row.children).filter(isVisible);
        if (children.length !== 2) continue;

        const r0 = children[0].getBoundingClientRect();
        const r1 = children[1].getBoundingClientRect();
        if (r1.top > r0.bottom - 2) {
          const misaligned = isRtl ? r1.right < r0.right - 20 : r1.left > r0.left + 20;
          if (misaligned) {
            violations.push({
              kind: 'wrapped-legend-misaligned',
              detail: `wrapped row drifted (first=[${Math.round(r0.left)},${Math.round(r0.right)}], second=[${Math.round(r1.left)},${Math.round(r1.right)}])`,
            });
          }
        }
      }

      return violations;
    },
    { dirToCheck: expectedDir, localeToCheck: expectedLocale ?? null }
  );
}

export async function switchWebLocale(page: Page, baseUrl: string, locale: string): Promise<void> {
  const targetOrigin = new URL(baseUrl).origin;
  if (!page.url().startsWith(targetOrigin)) {
    await page.goto('/?_locale=init');
  }
  await page.evaluate(value => {
    document.cookie = `Next_i18n=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
  }, locale);
}

export function localeHomePath(locale: string): string {
  return `/?_locale=${encodeURIComponent(locale)}`;
}
