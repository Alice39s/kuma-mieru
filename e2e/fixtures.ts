import percySnapshot from '@percy/playwright';
import {
  test as base,
  expect,
  type Browser,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { isMobileTargetId, MOBILE_TARGETS, openRemoteMobileSession } from './browserstack';

interface LocalTestFixtures {
  page: Page;
}

interface LocalWorkerFixtures {
  localBrowser: Browser | null;
}

async function runWithLocalBrowser(
  browser: Browser,
  testInfo: TestInfo,
  provide: (page: Page) => Promise<void>
): Promise<void> {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: testInfo.project.use.viewport,
    locale: 'en-US',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();

  try {
    await provide(page);
  } finally {
    if (testInfo.status !== testInfo.expectedStatus) {
      const screenshotPath = testInfo.outputPath('failure.png');
      await page.screenshot({ path: screenshotPath }).catch(() => {});
      await testInfo.attach('screenshot', {
        path: screenshotPath,
        contentType: 'image/png',
      });
    }
    await context.close();
  }
}

export const test = base.extend<LocalTestFixtures, LocalWorkerFixtures>({
  localBrowser: [
    async ({ playwright }, provide, workerInfo) => {
      if (isMobileTargetId(workerInfo.project.name)) {
        await provide(null);
        return;
      }

      const browser = await playwright.chromium.launch();
      try {
        await provide(browser);
      } finally {
        await browser.close();
      }
    },
    { scope: 'worker' as const },
  ],

  page: async ({ localBrowser, playwright }, provide, testInfo) => {
    if (isMobileTargetId(testInfo.project.name)) {
      const session = await openRemoteMobileSession(
        playwright,
        MOBILE_TARGETS[testInfo.project.name],
        testInfo
      );

      try {
        await provide(session.page);
      } finally {
        await session.finalize(testInfo);
      }
      return;
    }

    if (!localBrowser) {
      throw new Error(`Local browser was not initialized for project "${testInfo.project.name}".`);
    }

    await runWithLocalBrowser(localBrowser, testInfo, provide);
  },
});

export { expect };

export async function waitForDashboardReady(page: Page): Promise<void> {
  await expect(page.locator('.km-monitor-card').first()).toBeVisible({
    timeout: 25_000,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

export async function ensureSearchInputVisible(page: Page): Promise<Locator> {
  const searchInput = page.getByRole('searchbox');
  if (await searchInput.first().isVisible()) {
    return searchInput.first();
  }

  const toggleButton = page.getByRole('button', { name: /navigation menu/i }).first();
  await toggleButton.click();
  await expect(searchInput.first()).toBeVisible({ timeout: 5_000 });
  return searchInput.first();
}

export async function selectColorMode(page: Page, mode: 'Light' | 'Dark'): Promise<void> {
  const themeButton = page.getByRole('button', { name: /switch theme/i }).first();
  await themeButton.click();

  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  const menuItem = menu.getByRole('menuitem', { name: new RegExp(`^${mode}$`, 'i') });
  await expect(menuItem).toBeVisible();
  await menuItem.press('Enter');
  await expect(menu).toHaveCount(0);
}

export async function captureVisual(page: Page, name: string): Promise<void> {
  await percySnapshot(page, name);
}
