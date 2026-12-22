import { captureVisual, expect, selectColorMode, test, waitForDashboardReady } from '../fixtures';

test.describe('Kuma Mieru Percy Visual Baseline @visual', () => {
  test('captures home dashboard in light and dark mode', async ({ page }) => {
    await page.goto('/');
    await waitForDashboardReady(page);

    await selectColorMode(page, 'Light');
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await captureVisual(page, 'Dashboard Home - Light');

    await selectColorMode(page, 'Dark');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await captureVisual(page, 'Dashboard Home - Dark');
  });

  test('captures infra status page and monitor detail view', async ({ page }) => {
    await page.goto('/infra');
    await waitForDashboardReady(page);
    await captureVisual(page, 'Dashboard Infra Page');

    await page.locator('.km-monitor-card h3').first().click();
    await expect(page).toHaveURL(/\/monitor\/\d+/);
    await waitForDashboardReady(page);
    await captureVisual(page, 'Monitor Detail View');
  });

  test('captures theme playground drawer when demo mode is active', async ({ page }) => {
    await page.goto('/');
    await waitForDashboardReady(page);

    const playgroundButton = page.getByRole('button', { name: /theme playground/i }).first();
    await expect(playgroundButton).toBeVisible();
    await playgroundButton.click();

    await expect(page.getByRole('tab', { name: /presets/i })).toBeVisible();
    await captureVisual(page, 'Theme Playground Drawer');
  });
});
