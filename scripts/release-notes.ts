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
  '01-kuma-mieru.png': 'Kuma Mieru polar bear logo and seven variations',
  '02-dashboard.png': 'Demo dashboard with two of six monitors offline',
  '03-search.png': 'An empty search in dark mode',
  '04-tab-icons.png': 'How the tab icon follows the open page',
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

  const heading = imagePaths.some(path => path.startsWith('docs/benchmarks/'))
    ? 'Benchmarks and screenshots'
    : 'Screenshots';
  return `## ${heading}\n\n${blocks.join('\n\n')}`;
}

export function renderHighlights(
  repo: string,
  version: string,
  notes: string,
  images: string[]
): string {
  const cover = images.find(path => basename(path) === '01-kuma-mieru.png');
  const tabs = images.find(path => basename(path) === '04-tab-icons.png');
  return [
    cover && `![${formatImageTitle(cover)}](${buildTagImageUrl(repo, version, cover)})`,
    notes,
    tabs && `![${formatImageTitle(tabs)}](${buildTagImageUrl(repo, version, tabs)})`,
    renderVisualsSection(
      repo,
      version,
      images.filter(path => path !== cover && path !== tabs)
    ),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function renderUpgradeGuide(repo: string, version: string): string {
  const image = `ghcr.io/${repo.toLowerCase()}:${version.replace(/^v/, '')}`;
  return [
    '## Upgrade',
    '',
    'Pull the image before replacing the running container. Reuse your existing environment, mounts and port mappings.',
    '',
    '```bash',
    `docker pull ${image}`,
    '```',
    '',
    `For Docker Compose, set the service image to \`${image}\` and run these commands in your deployment directory.`,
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
    throw new Error(`git ${args[0]} failed: ${result.stderr.toString('utf8').trim()}`);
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

export function collectReleaseImages(cwd: string, fromRef: string, toRef: string | null): string[] {
  const refs = toRef === null ? ['--cached', fromRef] : [fromRef, toRef];
  const output = runGit(['diff', '--name-only', '--diff-filter=ACMR', ...refs, '--'], cwd);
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
  staged?: boolean;
}

function parseCliArgs(argv: string[]): CliArgs {
  const parsed: CliArgs = {
    to: 'HEAD',
    repo: process.env.GITHUB_REPOSITORY ?? 'Alice39s/kuma-mieru',
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === '--staged') {
      parsed.staged = true;
    } else if (arg === '--version' && next) {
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
  feat: { title: 'Features', semver: 'minor' },
  perf: { title: 'Performance', semver: 'patch' },
  fix: { title: 'Fixes', semver: 'patch' },
  refactor: { title: 'Refactoring', semver: 'patch' },
  docs: { title: 'Documentation', semver: 'patch' },
  build: { title: 'Build', semver: 'patch' },
  types: { title: 'Types', semver: 'patch' },
  chore: { title: 'Maintenance' },
  ci: { title: 'CI' },
  test: { title: 'Tests' },
  style: { title: 'Styles' },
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

  const resolveCommit = (ref: string) =>
    runGit(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`], cwd);
  const base = resolveCommit(fromRef);
  const head = resolveCommit(toRef);
  const rawCommits = await getGitDiff(base, head, cwd);
  const parsedCommits = parseCommits(rawCommits, config).filter(
    commit => !(commit.type === 'chore' && commit.scope === 'release')
  );

  const generatedChangelog = stripTopHeading(await generateMarkDown(parsedCommits, config));
  const releaseImages = collectReleaseImages(cwd, base, args.staged ? null : head);

  const customNotesPath = resolve(cwd, '.github', 'release-notes', `${targetTag}.md`);
  let customNotes = '';
  if (existsSync(customNotesPath)) {
    customNotes = (await readFile(customNotesPath, 'utf8')).trim();
  }

  const sections = [
    renderHighlights(args.repo, version, customNotes, releaseImages),
    generatedChangelog,
    renderUpgradeGuide(args.repo, version),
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
