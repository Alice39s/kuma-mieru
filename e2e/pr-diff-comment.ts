import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

export const COMMENT_MARKER = '<!-- kuma-mieru-visual-diff -->';

interface PreviewEntry {
  readonly file: string;
  readonly label: string;
}

const PREVIEW_ENTRIES: readonly PreviewEntry[] = [
  { file: 'home-light-desktop.png', label: 'Dashboard Home (Light, 1280px)' },
  { file: 'home-dark-desktop.png', label: 'Dashboard Home (Dark, 1280px)' },
  { file: 'home-mobile.png', label: 'Dashboard Home (Mobile, 375px)' },
  { file: 'home-fr-desktop.png', label: 'Dashboard Home (fr-FR, 1280px)' },
  { file: 'monitor-detail.png', label: 'Monitor Detail (1280px)' },
  { file: 'docs-home-zh.png', label: 'Docs Home (zh, 1280px)' },
  { file: 'docs-home-en.png', label: 'Docs Home (en, 1280px)' },
];

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function formatImageCell(url: string, alt: string, available: boolean): string {
  if (!available) {
    return '_Not present in base revision_';
  }
  return `<img src="${url}" alt="${alt}" width="100%" />`;
}

function buildCommentBody(): string {
  const repo = requireEnv('GITHUB_REPOSITORY');
  const prNumber = requireEnv('PR_NUMBER');
  const shortSha = requireEnv('PR_SHORT_SHA');
  const baseRef = process.env.PR_BASE_REF?.trim() || 'main';
  const changedScope = process.env.CHANGED_SCOPE?.trim() || 'web';
  const percyUrl = process.env.PERCY_BUILD_URL?.trim();
  const mobileStatus = process.env.MOBILE_JOB_RESULT?.trim() || 'skipped';
  const previewsDir = path.resolve(process.env.PREVIEWS_LOCAL_DIR?.trim() || '.pr-visual');

  const rawBase = `https://raw.githubusercontent.com/${repo}/visual-previews/pr-${prNumber}/${shortSha}`;

  const sections: string[] = [
    COMMENT_MARKER,
    '### Visual & BrowserStack Preview Diff',
    '',
    `- **Changed surface**: ${changedScope}`,
    `- **Commit**: \`${shortSha}\` vs \`${baseRef}\``,
    `- **BrowserStack Automate Mobile**: \`${mobileStatus}\` (Pixel 9 Android 17 Chrome & iPhone 15 iOS 26 Safari)`,
  ];

  if (percyUrl) {
    sections.push(
      `- **Percy Cross-Browser Diff (Chrome / Firefox / Edge / Safari)**: [Inspect build](${percyUrl})`
    );
  }

  const rows: string[] = [];
  for (const entry of PREVIEW_ENTRIES) {
    const beforePath = path.join(previewsDir, 'before', entry.file);
    const afterPath = path.join(previewsDir, 'after', entry.file);
    const hasAfter = existsSync(afterPath);
    if (!hasAfter) {
      continue;
    }

    const hasBefore = existsSync(beforePath);
    const beforeCell = formatImageCell(
      `${rawBase}/before/${entry.file}`,
      `Before: ${entry.label}`,
      hasBefore
    );
    const afterCell = formatImageCell(
      `${rawBase}/after/${entry.file}`,
      `After: ${entry.label}`,
      true
    );

    rows.push(
      `<details open>`,
      `<summary><strong>${entry.label}</strong></summary>`,
      '',
      `<table>`,
      `<thead><tr><th width="50%">Before (${baseRef})</th><th width="50%">After (${shortSha})</th></tr></thead>`,
      `<tbody><tr><td>${beforeCell}</td><td>${afterCell}</td></tr></tbody>`,
      `</table>`,
      `</details>`
    );
  }

  if (rows.length > 0) {
    sections.push('', ...rows);
  }

  return `${sections.join('\n')}\n`;
}

const outFile = path.resolve(process.argv[2] ?? '.pr-visual/comment.md');
const markdown = buildCommentBody();
await writeFile(outFile, markdown, 'utf8');
console.log(`Wrote PR visual comparison comment to ${outFile}`);
