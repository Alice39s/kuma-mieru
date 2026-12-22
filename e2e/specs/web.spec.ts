import { ensureSearchInputVisible, expect, test, waitForDashboardReady } from '../fixtures';
import {
  collectLayoutViolations,
  localeHomePath,
  switchWebLocale,
  WEB_LOCALE_KEYS,
} from '../i18n-audit';

test.describe('Kuma Mieru Dashboard E2E', () => {
  test('renders status page and reports healthy API status', async ({ page }) => {
    await page.goto('/');
    await waitForDashboardReady(page);

    const isHealthy = await page.evaluate(async () => {
      const response = await fetch('/api/health');
      return response.ok;
    });
    expect(isHealthy).toBe(true);

    await expect(page.locator('.km-monitor-card').first()).toBeVisible();
    await expect(page.locator('header')).toBeVisible();
  });

  test('switches between configured status page tabs', async ({ page }) => {
    await page.goto('/');
    await waitForDashboardReady(page);

    const infraTab = page.locator('nav[aria-label] a[href="/infra"]').first();
    await expect(infraTab).toBeVisible();
    await infraTab.click();

    await expect(page).toHaveURL(/\/infra\/?$/);
    await waitForDashboardReady(page);
  });

  test('filters monitors via search and clears query', async ({ page }) => {
    await page.goto('/');
    await waitForDashboardReady(page);

    const cards = page.locator('.km-monitor-card');
    const initialCount = await cards.count();
    expect(initialCount).toBeGreaterThan(0);

    const searchInput = await ensureSearchInputVisible(page);
    await searchInput.fill('__no_such_monitor_e2e__');
    await expect(cards).toHaveCount(0);

    const clearButton = page.locator('button[data-slot="clear-button"]:visible').first();
    await expect(clearButton).toBeVisible();
    await clearButton.click();
    await expect(page.getByText('__no_such_monitor_e2e__')).toHaveCount(0);

    const menuToggle = page.getByRole('button', { name: /navigation menu/i }).first();
    if (await menuToggle.isVisible()) {
      await menuToggle.click();
    }
    await expect(cards.first()).toBeVisible();
  });

  test('opens monitor detail page and navigates back', async ({ page }) => {
    await page.goto('/');
    await waitForDashboardReady(page);

    const firstHeading = page.locator('.km-monitor-card h3').first();
    const monitorTitle = (await firstHeading.innerText()).trim();
    expect(monitorTitle.length).toBeGreaterThan(0);

    await firstHeading.click();
    await expect(page).toHaveURL(/\/monitor\/\d+/);
    await waitForDashboardReady(page);
    await expect(page.locator('.km-monitor-card h3').first()).toContainText(monitorTitle);

    await page.locator('main button', { hasText: '←' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('renders all configured locales without horizontal overflow', async ({ page }, testInfo) => {
    const baseUrl = testInfo.project.use.baseURL ?? 'http://localhost:3000';
    const failures: string[] = [];

    for (const locale of WEB_LOCALE_KEYS) {
      await switchWebLocale(page, baseUrl, locale);
      await page.goto(localeHomePath(locale));
      await waitForDashboardReady(page);

      const issues = await collectLayoutViolations(page, locale);
      for (const issue of issues) {
        failures.push(`[${locale}] ${issue.kind}: ${issue.detail}`);
      }
    }

    expect(failures, failures.join('\n')).toEqual([]);
  });
});
