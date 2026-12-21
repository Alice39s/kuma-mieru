import { captureVisual, expect, test } from '../fixtures';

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
});
