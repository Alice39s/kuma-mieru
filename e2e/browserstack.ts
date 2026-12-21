import { execFileSync } from 'node:child_process';
import type {
  Browser,
  BrowserContext,
  Page,
  PlaywrightWorkerArgs,
  TestInfo,
} from '@playwright/test';

export type MobileTargetId = 'bs-android' | 'bs-ios';

export interface MobileTargetConfig {
  readonly id: MobileTargetId;
  readonly engine: 'android' | 'ios';
  readonly browserName: 'chrome' | 'safari';
  readonly deviceName: string;
  readonly osVersion: string;
}

export const MOBILE_TARGETS: Record<MobileTargetId, MobileTargetConfig> = {
  'bs-android': {
    id: 'bs-android',
    engine: 'android',
    browserName: 'chrome',
    deviceName: 'Google Pixel 9',
    osVersion: '17.0',
  },
  'bs-ios': {
    id: 'bs-ios',
    engine: 'ios',
    browserName: 'safari',
    deviceName: 'iPhone 15',
    osVersion: '26',
  },
};

function readClientPlaywrightVersion(): string {
  const versionOutput = execFileSync('bunx', ['playwright', '--version'], {
    encoding: 'utf8',
  }).trim();
  const parsed = versionOutput.split(/\s+/).at(-1);
  if (!parsed) {
    throw new Error(`Unable to parse Playwright version from output: "${versionOutput}"`);
  }
  return parsed;
}

let cachedPlaywrightVersion: string | null = null;

function getPlaywrightVersion(): string {
  if (!cachedPlaywrightVersion) {
    cachedPlaywrightVersion = readClientPlaywrightVersion();
  }
  return cachedPlaywrightVersion;
}

export function isMobileTargetId(projectName: string): projectName is MobileTargetId {
  return projectName === 'bs-android' || projectName === 'bs-ios';
}

export function requireBrowserStackCredentials(): { username: string; accessKey: string } {
  const username = process.env.BROWSERSTACK_USERNAME?.trim();
  const accessKey = process.env.BROWSERSTACK_ACCESS_KEY?.trim();

  if (!username || !accessKey) {
    throw new Error(
      'Missing BROWSERSTACK_USERNAME or BROWSERSTACK_ACCESS_KEY for BrowserStack Automate Mobile run.'
    );
  }

  return { username, accessKey };
}

export function buildBrowserStackWsEndpoint(
  target: MobileTargetConfig,
  sessionName: string
): string {
  const { username, accessKey } = requireBrowserStackCredentials();
  const isLocalEnabled = process.env.BROWSERSTACK_LOCAL === 'true';
  const localIdentifier = process.env.BROWSERSTACK_LOCAL_IDENTIFIER?.trim();

  const capabilities: Record<string, string> = {
    browserName: target.browserName,
    deviceName: target.deviceName,
    osVersion: target.osVersion,
    realMobile: 'true',
    projectName: process.env.BROWSERSTACK_PROJECT_NAME?.trim() || 'kuma-mieru',
    buildName: process.env.BROWSERSTACK_BUILD_NAME?.trim() || 'kuma-mieru-mobile',
    name: sessionName,
    'browserstack.username': username,
    'browserstack.accessKey': accessKey,
    'browserstack.local': isLocalEnabled ? 'true' : 'false',
    'client.playwrightVersion': getPlaywrightVersion(),
  };

  if (isLocalEnabled && localIdentifier) {
    capabilities['browserstack.localIdentifier'] = localIdentifier;
  }

  return `wss://cdp.browserstack.com/playwright?caps=${encodeURIComponent(JSON.stringify(capabilities))}`;
}

export interface RemoteMobileSession {
  page: Page;
  finalize: (testInfo: TestInfo) => Promise<void>;
}

async function markSessionStatus(page: Page, testInfo: TestInfo): Promise<void> {
  const status = testInfo.status === 'passed' ? 'passed' : 'failed';
  const reason =
    testInfo.error?.message?.slice(0, 240) ||
    `${testInfo.title} finished with status ${String(testInfo.status)}`;
  const executorCommand = `browserstack_executor: ${JSON.stringify({
    action: 'setSessionStatus',
    arguments: { status, reason },
  })}`;

  try {
    await page.evaluate(() => {}, executorCommand);
  } catch {
    // Closing remote browser session still succeeds even if executor telemetry call fails.
  }
}

async function closeRemoteResources(
  page: Page,
  testInfo: TestInfo,
  closeContainer: () => Promise<void>,
  remoteHandle: { close: () => Promise<void> }
): Promise<void> {
  try {
    await markSessionStatus(page, testInfo);
  } finally {
    try {
      await closeContainer();
    } finally {
      await remoteHandle.close();
    }
  }
}

export async function openRemoteMobileSession(
  playwright: PlaywrightWorkerArgs['playwright'],
  target: MobileTargetConfig,
  testInfo: TestInfo
): Promise<RemoteMobileSession> {
  const wsEndpoint = buildBrowserStackWsEndpoint(target, `${target.id} | ${testInfo.title}`);

  if (target.engine === 'android') {
    const device = await playwright._android.connect(wsEndpoint);
    try {
      await device.shell('am force-stop com.android.chrome');
      const context = await device.launchBrowser({
        baseURL: testInfo.project.use.baseURL,
      });
      const page = await context.newPage();

      // Closing Playwright's Android context via ADB hangs until BrowserStack's idle timeout;
      // closing the page and disconnecting the device tears down the session in <1s.
      return {
        page,
        finalize: info => closeRemoteResources(page, info, () => page.close(), device),
      };
    } catch (error) {
      await device.close().catch(() => {});
      throw error;
    }
  }

  const browser: Browser = await playwright.webkit.connect(wsEndpoint);
  let context: BrowserContext | null = null;
  try {
    context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
    });
    const activeContext = context;
    const page = await activeContext.newPage();

    return {
      page,
      finalize: info => closeRemoteResources(page, info, () => activeContext.close(), browser),
    };
  } catch (error) {
    await context?.close().catch(() => {});
    await browser.close().catch(() => {});
    throw error;
  }
}
