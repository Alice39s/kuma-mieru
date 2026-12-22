import { expect, test, waitForDashboardReady } from '../fixtures';
import {
  collectLayoutViolations,
  localeHomePath,
  switchWebLocale,
  WEB_LOCALE_KEYS,
} from '../i18n-audit';
import {
  README_BADGE_VARIANTS,
  renderLocalizationBanner,
  TARGET_LOCALES,
} from '../../scripts/crowdin-badge';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 375, height: 812 },
] as const;

test.describe('Multi-Locale Web UI Alignment Audit', () => {
  test('renders all configured web locales without layout overflow on desktop and mobile', async ({
    page,
  }, testInfo) => {
    const baseUrl = testInfo.project.use.baseURL ?? 'http://localhost:3000';
    const failures: string[] = [];

    for (const locale of WEB_LOCALE_KEYS) {
      await switchWebLocale(page, baseUrl, locale);

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(localeHomePath(locale));
        await waitForDashboardReady(page);

        const homeIssues = await collectLayoutViolations(page, locale);
        for (const issue of homeIssues) {
          failures.push(`[${locale}][${viewport.name}][/] ${issue.kind}: ${issue.detail}`);
        }

        if (viewport.name === 'desktop') {
          const searchInput = page.getByRole('searchbox').first();
          if (await searchInput.isVisible()) {
            const cards = page.locator('.km-monitor-card');
            const initialCount = await cards.count();
            await searchInput.fill('API');
            await expect(cards).not.toHaveCount(initialCount);
            const filterIssues = await collectLayoutViolations(page, locale);
            for (const issue of filterIssues) {
              failures.push(`[${locale}][desktop][filter] ${issue.kind}: ${issue.detail}`);
            }
            await searchInput.fill('');
            await expect(cards).toHaveCount(initialCount);
          }

          const playgroundButton = page.locator('header button:has(svg.lucide-palette)').first();
          if (await playgroundButton.isVisible()) {
            const drawer = page.locator('[data-theme-playground="drawer"]');
            await playgroundButton.click();
            await expect(drawer).toBeVisible();
            const drawerIssues = await collectLayoutViolations(page, locale);
            for (const issue of drawerIssues) {
              failures.push(`[${locale}][desktop][playground] ${issue.kind}: ${issue.detail}`);
            }
            await page.keyboard.press('Escape');
            await expect(drawer).toBeHidden();
          }
        }
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });

  test('renders Crowdin README badge SVGs without text overlapping locale chips', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 300 });
    const progress = TARGET_LOCALES.map(locale => ({ locale, approvedPercent: 100 }));
    const failures: string[] = [];

    for (const [variant, copy] of Object.entries(README_BADGE_VARIANTS)) {
      const svg = renderLocalizationBanner(progress, copy);
      await page.setContent(`<!doctype html><html><body style="margin:0">${svg}</body></html>`);
      await page.evaluate(() => document.fonts.ready);

      const overlaps = await page.evaluate(() => {
        const issues: string[] = [];
        for (const textEl of Array.from(document.querySelectorAll('svg > text'))) {
          const bbox = (textEl as SVGTextElement).getBBox();
          if (bbox.x + bbox.width > 488) {
            issues.push(
              `"${textEl.textContent}" ends at x=${Math.round(bbox.x + bbox.width)} (> 488px before chips)`
            );
          }
        }
        return issues;
      });

      for (const detail of overlaps) {
        failures.push(`[crowdin-${variant}.svg] ${detail}`);
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });
});
