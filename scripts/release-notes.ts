/// <reference types="bun" />
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';
import {
  generateMarkDown,
  getGitDiff,
  loadChangelogConfig,
  parseCommits,
  type ChangelogConfig,
} from 'changelogen';

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
const RELEASE_IMAGE_PREFIXES = ['docs/benchmarks/', 'docs/releases/'];

const KNOWN_IMAGE_TITLES: Record<string, string> = {
  'hono-bun-throughput-latency.png': 'Hono on Bun Gateway: Throughput & Latency',
  'hono-bun-startup-footprint.png': 'Hono on Bun Gateway: Cold Start & Footprint',
  '01-theme-playground-md3.png': 'Theme Playground: Material Design 3 (Light Mode)',
  '02-theme-presets-gallery.png': 'Theme Playground: 50 Dual-Mode Presets (Tokyo Night Dark)',
  '03-theme-tactile-showcase.png':
    'Tactile, Cyber & Editorial Themes: Neo Brutalism, Claymorphism, Cyberpunk & Vintage Paper',
  '04-theme-windows-eras.png': 'Windows Era Themes: Win95, Win2k, WinXP, Win10 & Win11',
};

const ACRONYMS = new Set([
  'api',
  'ssr',
  'ci',
  'cd',
  'cpu',
  'rss',
  'http',
  'https',
  'etag',
  'swr',
  'bun',
  'hono',
  'md3',
  'css',
  'wcag',
  'xp',
]);

export function isReleaseImagePath(filePath: string): boolean {
  const normalized = filePath.replaceAll('\\', '/').replace(/^\.\//, '');
  const ext = extname(normalized).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(ext)) return false;
  return RELEASE_IMAGE_PREFIXES.some(prefix => normalized.startsWith(prefix));
}

export function formatImageTitle(filePath: string): string {
  const fileName = basename(filePath);
  if (KNOWN_IMAGE_TITLES[fileName]) {
    return KNOWN_IMAGE_TITLES[fileName];
  }
  const stem = fileName.slice(0, fileName.length - extname(fileName).length);
  return stem
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(word => {
      const lower = word.toLowerCase();
      if (ACRONYMS.has(lower)) {
        return lower === 'bun' ? 'Bun' : lower === 'hono' ? 'Hono' : lower.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function buildTagImageUrl(repo: string, version: string, filePath: string): string {
  const cleanTag = version.startsWith('v') ? version : `v${version}`;
  const cleanPath = filePath.replaceAll('\\', '/').replace(/^\/+/, '');
  const encodedPath = cleanPath
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
  return `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(cleanTag)}/${encodedPath}`;
}

export function renderVisualsSection(repo: string, version: string, imagePaths: string[]): string {
  if (imagePaths.length === 0) return '';

  const blocks = imagePaths.map(filePath => {
    const title = formatImageTitle(filePath);
    const url = buildTagImageUrl(repo, version, filePath);
    return `### ${title}\n\n![${title}](${url})`;
  });

  return `## 📊 Benchmarks & Visuals\n\n${blocks.join('\n\n')}`;
}

export function renderUpgradeGuide(repo: string): string {
  const repoLower = repo.toLowerCase();
  return [
    '## 🔄 Upgrade Guide',
    '',
    '### Docker',
    '',
    '```bash',
    'docker stop kuma-mieru',
    'docker rm kuma-mieru',
    '',
    `docker pull ghcr.io/${repoLower}:1`,
    '',
    'docker run -d \\',
    '  --name kuma-mieru \\',
    '  -p 3883:3000 \\',
    '  -e UPTIME_KUMA_URLS=https://your_uptime_kuma_url/status/your_page_id \\',
    '  -e KUMA_MIERU_TITLE="My Status Page" \\',
    `  ghcr.io/${repoLower}:1`,
    '```',
    '',
    '### Docker Compose',
    '',
    '```bash',
    'docker compose pull',
    'docker compose up -d',
    '```',
  ].join('\n');
}

function runGit(args: string[], cwd: string): string {
  const result = Bun.spawnSync(['git', ...args], {
    cwd,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0) {
    return '';
  }
  return result.stdout.toString('utf8').trim();
}

export function resolvePreviousTag(cwd: string, targetTag: string): string {
  const tagsRaw = runGit(['tag', '--list', 'v*', '--sort=-v:refname'], cwd);
  const tags = tagsRaw
    .split('\n')
    .map(t => t.trim())
    .filter(Boolean);

  for (const tag of tags) {
    if (tag !== targetTag) {
      return tag;
    }
  }

  return runGit(['rev-list', '--max-parents=0', 'HEAD'], cwd).split('\n')[0]?.trim() ?? '';
}

export function collectReleaseImages(cwd: string, fromRef: string, toRef: string): string[] {
  const diffRange = fromRef ? `${fromRef}..${toRef}` : toRef;
  const output = runGit(['diff', '--name-only', '--diff-filter=ACMR', diffRange], cwd);
  if (!output) return [];

  const unique = new Set<string>();
  for (const line of output.split('\n')) {
    const normalized = line.trim();
    if (!normalized || !isReleaseImagePath(normalized)) continue;
    if (existsSync(resolve(cwd, normalized))) {
      unique.add(normalized);
    }
  }
  return Array.from(unique).sort();
}

function stripTopHeading(markdown: string): string {
  return markdown.replace(/^##\s+[^\n]+\n+/, '').trim();
}

interface CliArgs {
  version?: string;
  from?: string;
  to: string;
  repo: string;
  out?: string;
  assetsOut?: string;
}

function parseCliArgs(argv: string[]): CliArgs {
  const parsed: CliArgs = {
    to: 'HEAD',
    repo: process.env.GITHUB_REPOSITORY ?? 'Alice39s/kuma-mieru',
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === '--version' && next) {
      parsed.version = next.replace(/^v/, '');
      i++;
    } else if (arg === '--from' && next) {
      parsed.from = next;
      i++;
    } else if (arg === '--to' && next) {
      parsed.to = next;
      i++;
    } else if (arg === '--repo' && next) {
      parsed.repo = next;
      i++;
    } else if (arg === '--out' && next) {
      parsed.out = next;
      i++;
    } else if (arg === '--assets-out' && next) {
      parsed.assetsOut = next;
      i++;
    }
  }

  return parsed;
}

const CHANGELOG_TYPES: ChangelogConfig['types'] = {
  feat: { title: '🚀 Enhancements', semver: 'minor' },
  perf: { title: '⚡ Performance', semver: 'patch' },
  fix: { title: '🩹 Fixes', semver: 'patch' },
  refactor: { title: '💅 Refactors', semver: 'patch' },
  docs: { title: '📖 Documentation', semver: 'patch' },
  build: { title: '📦 Build', semver: 'patch' },
  types: { title: '🌊 Types', semver: 'patch' },
  chore: { title: '🏡 Chore' },
  ci: { title: '🤖 CI' },
  test: { title: '✅ Tests' },
  style: { title: '🎨 Styles' },
};

async function main() {
  const cwd = process.cwd();
  const args = parseCliArgs(process.argv.slice(2));

  const webPkgRaw = await readFile(resolve(cwd, 'apps/web/package.json'), 'utf8');
  const webPkg = JSON.parse(webPkgRaw) as { version: string };
  const version = args.version ?? webPkg.version;
  const targetTag = `v${version}`;
  const fromRef = args.from || resolvePreviousTag(cwd, targetTag);
  const toRef = args.to;

  const config = await loadChangelogConfig(cwd, {
    from: fromRef,
    to: toRef,
    newVersion: version,
    repo: {
      provider: 'github',
      domain: 'github.com',
      repo: args.repo,
    },
    types: CHANGELOG_TYPES,
    tokens: {
      github: process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN,
    },
    excludeAuthors: ['dependabot[bot]', 'github-actions[bot]'],
    hideAuthorEmail: true,
  });

  const rawCommits = await getGitDiff(fromRef, toRef, cwd);
  const parsedCommits = parseCommits(rawCommits, config).filter(
    commit => !(commit.type === 'chore' && commit.scope === 'release')
  );

  const generatedChangelog = stripTopHeading(await generateMarkDown(parsedCommits, config));
  const releaseImages = collectReleaseImages(cwd, fromRef, toRef);
  const visualsSection = renderVisualsSection(args.repo, version, releaseImages);

  const customNotesPath = resolve(cwd, '.github', 'release-notes', `${targetTag}.md`);
  let customNotes = '';
  if (existsSync(customNotesPath)) {
    customNotes = (await readFile(customNotesPath, 'utf8')).trim();
  }

  const sections = [
    customNotes,
    visualsSection,
    generatedChangelog ||
      `_No user-facing commits recorded between \`${fromRef}\` and \`${toRef}\`._`,
    renderUpgradeGuide(args.repo),
  ].filter(Boolean);

  const finalBody = `${sections.join('\n\n')}\n`;

  if (args.out) {
    const outPath = resolve(cwd, args.out);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, finalBody, 'utf8');
  } else {
    process.stdout.write(finalBody);
  }

  if (args.assetsOut) {
    const assetsOutPath = resolve(cwd, args.assetsOut);
    await mkdir(dirname(assetsOutPath), { recursive: true });
    await writeFile(
      assetsOutPath,
      releaseImages.length > 0 ? `${releaseImages.join('\n')}\n` : '',
      'utf8'
    );
  }
}

if (import.meta.main) {
  await main();
}
