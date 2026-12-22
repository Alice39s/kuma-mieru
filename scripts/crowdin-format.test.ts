import { describe, expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatCrowdinMdxFiles, unescapeInlineCodeAngles } from './crowdin-format';

describe('unescapeInlineCodeAngles', () => {
  test('unescapes angle brackets inside single-backtick inline code', () => {
    const input = 'Format: `https://\\<host>/status/\\<page ID>` and `>=26.15.1 \\<27`.';
    expect(unescapeInlineCodeAngles(input)).toBe(
      'Format: `https://<host>/status/<page ID>` and `>=26.15.1 <27`.'
    );
  });

  test('supports multi-backtick inline code spans', () => {
    const input = 'Use ``tag v\\<version> with `backticks` `` here.';
    expect(unescapeInlineCodeAngles(input)).toBe('Use ``tag v<version> with `backticks` `` here.');
  });

  test('leaves prose escapes and fenced code blocks untouched', () => {
    const input = [
      'Latency is \\<100ms in prose.',
      '',
      '```ts',
      'const pattern = "\\<host>";',
      '```',
      '',
      'Check `sha-\\<short hash>` tag.',
    ].join('\n');

    expect(unescapeInlineCodeAngles(input)).toBe(
      [
        'Latency is \\<100ms in prose.',
        '',
        '```ts',
        'const pattern = "\\<host>";',
        '```',
        '',
        'Check `sha-<short hash>` tag.',
      ].join('\n')
    );
  });
});

describe('formatCrowdinMdxFiles', () => {
  test('updates only MDX files with escaped angle brackets inside inline code', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'crowdin-format-'));
    try {
      const targetFile = join(dir, 'sample.fr.mdx');
      const untouchedFile = join(dir, 'clean.fr.mdx');

      await writeFile(targetFile, 'URL: `/status/\\<page ID>`\n', 'utf8');
      await writeFile(untouchedFile, 'URL: `/status/<page ID>`\n', 'utf8');

      const updated = await formatCrowdinMdxFiles([dir]);
      expect(updated).toEqual([targetFile]);
      expect(await Bun.file(targetFile).text()).toBe('URL: `/status/<page ID>`\n');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
