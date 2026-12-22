import { captureVisual, expect, test } from '../fixtures';
import { collectLayoutViolations, getDocsLocaleKeys } from '../i18n-audit';

test.describe('Kuma Mieru Docs E2E and Visual @visual', () => {
  test('renders zh and en documentation pages cleanly', async ({ page }) => {
    await page.goto('/zh/');
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await captureVisual(page, 'Docs Home - zh');

    await page.goto('/en/');
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await captureVisual(page, 'Docs Home - en');

    await page.goto('/en/configuration/environment/');
    await expect(page.locator('main h1').first()).toBeVisible();
    await captureVisual(page, 'Docs Configuration - Environment');
  });

  test('renders every configured docs locale without horizontal overflow on desktop and mobile', async ({
    page,
  }) => {
    const docsLocales = getDocsLocaleKeys();
    const viewports = [
      { name: 'desktop', width: 1280, height: 800 },
      { name: 'mobile', width: 375, height: 812 },
    ] as const;
    const failures: string[] = [];

    for (const locale of docsLocales) {
      for (const viewport of viewports) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        for (const route of [`/${locale}/`, `/${locale}/configuration/environment/`]) {
          await page.goto(route);
          await expect(page.locator('main h1').first()).toBeVisible({ timeout: 20_000 });
          await page.evaluate(() => document.fonts.ready);

          const issues = await collectLayoutViolations(page);
          for (const issue of issues) {
            failures.push(
              `[docs:${locale}][${viewport.name}][${route}] ${issue.kind}: ${issue.detail}`
            );
          }
        }
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });
});
