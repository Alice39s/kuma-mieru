/// <reference types="bun" />
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

interface FenceState {
  char: '`' | '~';
  length: number;
}

const DEFAULT_DOCS_DIR = 'apps/docs/content/docs';

function matchFenceDelimiter(line: string): FenceState | null {
  const trimmed = line.trimStart();
  const match = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
  if (!match) return null;

  const marker = match[1];
  const rest = match[2] ?? '';
  const char = marker[0] as '`' | '~';

  if (char === '`' && rest.includes('`')) {
    return null;
  }

  return { char, length: marker.length };
}

function unescapeLineInlineCode(line: string): string {
  let result = '';
  let index = 0;

  while (index < line.length) {
    if (line[index] !== '`') {
      result += line[index];
      index += 1;
      continue;
    }

    let runLength = 1;
    while (index + runLength < line.length && line[index + runLength] === '`') {
      runLength += 1;
    }

    const fence = '`'.repeat(runLength);
    let closeIndex = -1;
    let searchFrom = index + runLength;

    while (searchFrom < line.length) {
      const candidate = line.indexOf(fence, searchFrom);
      if (candidate === -1) break;

      const beforeOk = candidate === 0 || line[candidate - 1] !== '`';
      const afterIndex = candidate + runLength;
      const afterOk = afterIndex >= line.length || line[afterIndex] !== '`';

      if (beforeOk && afterOk) {
        closeIndex = candidate;
        break;
      }

      searchFrom = candidate + 1;
    }

    if (closeIndex === -1) {
      result += fence;
      index += runLength;
      continue;
    }

    const inner = line.slice(index + runLength, closeIndex).replaceAll('\\<', '<');
    result += `${fence}${inner}${fence}`;
    index = closeIndex + runLength;
  }

  return result;
}

/**
 * Removes Crowdin MDX exporter backslash escapes before `<` inside inline code spans
 * while leaving fenced code blocks and MDX prose outside code spans untouched.
 */
export function unescapeInlineCodeAngles(markdown: string): string {
  const lines = markdown.split('\n');
  let activeFence: FenceState | null = null;

  const normalized = lines.map(line => {
    const fence = matchFenceDelimiter(line);
    if (activeFence) {
      if (
        fence &&
        fence.char === activeFence.char &&
        fence.length >= activeFence.length &&
        line.trim().length === fence.length
      ) {
        activeFence = null;
      }
      return line;
    }

    if (fence) {
      activeFence = fence;
      return line;
    }

    return unescapeLineInlineCode(line);
  });

  return normalized.join('\n');
}

async function collectMdxFiles(targetPath: string): Promise<string[]> {
  const resolved = resolve(targetPath);
  const info = await stat(resolved);

  if (info.isFile()) {
    return resolved.endsWith('.mdx') ? [resolved] : [];
  }

  const entries = await readdir(resolved, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(entry => {
        const entryPath = join(resolved, entry.name);
        if (entry.isDirectory()) return collectMdxFiles(entryPath);
        return entry.isFile() && entry.name.endsWith('.mdx')
          ? Promise.resolve([entryPath])
          : Promise.resolve([]);
      })
  );

  return nested.flat();
}

export async function formatCrowdinMdxFiles(paths: readonly string[]): Promise<string[]> {
  const targets = paths.length > 0 ? paths : [DEFAULT_DOCS_DIR];
  const files = (await Promise.all(targets.map(target => collectMdxFiles(target)))).flat();
  const updated: string[] = [];

  for (const filePath of files) {
    const original = await readFile(filePath, 'utf8');
    const normalized = unescapeInlineCodeAngles(original);
    if (normalized !== original) {
      await writeFile(filePath, normalized, 'utf8');
      updated.push(filePath);
    }
  }

  return updated;
}

if (import.meta.main) {
  const updatedFiles = await formatCrowdinMdxFiles(Bun.argv.slice(2));
  console.log(`Normalized ${updatedFiles.length} Crowdin MDX file(s).`);
}
