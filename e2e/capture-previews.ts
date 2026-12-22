import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { expect, selectColorMode, waitForDashboardReady } from './fixtures';

const STABILIZE_STYLE = `
  *, *::before, *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    transition-duration: 0s !important;
    transition-delay: 0s !important;
  }
  .km-surface-panel .km-progress-fill {
    width: 100% !important;
  }
  .km-surface-panel .km-numeric {
    visibility: hidden !important;
  }
`;

async function preparePage(page: Page): Promise<void> {
  await page.addStyleTag({ content: STABILIZE_STYLE });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

async function captureWebPreviews(outDir: string, webBaseUrl: string): Promise<void> {
  const browser = await chromium.launch();
  try {
    const desktop = await browser.newContext({
      baseURL: webBaseUrl,
      viewport: { width: 1280, height: 800 },
      locale: 'en-US',
      reducedMotion: 'reduce',
    });
    const page = await desktop.newPage();

    await page.goto('/');
    await waitForDashboardReady(page);
    await preparePage(page);

    await selectColorMode(page, 'Light');
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.screenshot({ path: path.join(outDir, 'home-light-desktop.png'), fullPage: false });

    await selectColorMode(page, 'Dark');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.screenshot({ path: path.join(outDir, 'home-dark-desktop.png'), fullPage: false });

    await selectColorMode(page, 'Light');
    await page.locator('.km-monitor-card h3').first().click();
    await expect(page).toHaveURL(/\/monitor\/\d+/);
    await waitForDashboardReady(page);
    await preparePage(page);
    await page.screenshot({ path: path.join(outDir, 'monitor-detail.png'), fullPage: false });
    await desktop.close();

    const mobile = await browser.newContext({
      baseURL: webBaseUrl,
      viewport: { width: 375, height: 812 },
      locale: 'en-US',
      reducedMotion: 'reduce',
    });
    const mobilePage = await mobile.newPage();
    await mobilePage.goto('/');
    await waitForDashboardReady(mobilePage);
    await preparePage(mobilePage);
    await mobilePage.screenshot({ path: path.join(outDir, 'home-mobile.png'), fullPage: false });
    await mobile.close();

    const frenchDesktop = await browser.newContext({
      baseURL: webBaseUrl,
      viewport: { width: 1280, height: 800 },
      locale: 'fr-FR',
      reducedMotion: 'reduce',
    });
    await frenchDesktop.addCookies([{ name: 'Next_i18n', value: 'fr-FR', url: webBaseUrl }]);
    const frenchPage = await frenchDesktop.newPage();
    await frenchPage.goto('/');
    await waitForDashboardReady(frenchPage);
    await preparePage(frenchPage);
    await frenchPage.screenshot({
      path: path.join(outDir, 'home-fr-desktop.png'),
      fullPage: false,
    });
    await frenchDesktop.close();
  } finally {
    await browser.close();
  }
}

async function captureDocsPreviews(outDir: string, docsBaseUrl: string): Promise<void> {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      baseURL: docsBaseUrl,
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();

    await page.goto('/zh/');
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 20_000 });
    await preparePage(page);
    await page.screenshot({ path: path.join(outDir, 'docs-home-zh.png'), fullPage: false });

    await page.goto('/en/');
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 20_000 });
    await preparePage(page);
    await page.screenshot({ path: path.join(outDir, 'docs-home-en.png'), fullPage: false });
    await context.close();
  } finally {
    await browser.close();
  }
}

const outDir = path.resolve(process.argv[2] ?? '.pr-visual/after');
const webUrl = process.env.WEB_PREVIEW_URL?.trim();
const docsUrl = process.env.DOCS_PREVIEW_URL?.trim();

if (!webUrl && !docsUrl) {
  throw new Error('Set WEB_PREVIEW_URL and/or DOCS_PREVIEW_URL before capturing previews.');
}

await mkdir(outDir, { recursive: true });

if (webUrl) {
  await captureWebPreviews(outDir, webUrl);
}
if (docsUrl) {
  await captureDocsPreviews(outDir, docsUrl);
}
