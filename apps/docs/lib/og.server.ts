import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Renderer } from 'takumi-js/node';
import type { Locale } from './i18n';

type OgFontKey = 'sc' | 'kr';

interface OgFontConfig {
  family: string;
  packageName: string;
}

/** Takumi ships no CJK glyphs; Korean pages need Noto Sans KR while other locales share Noto Sans SC. */
const ogFonts = {
  sc: {
    family: 'Noto Sans SC Variable',
    packageName: 'noto-sans-sc',
  },
  kr: {
    family: 'Noto Sans KR Variable',
    packageName: 'noto-sans-kr',
  },
} as const satisfies Record<OgFontKey, OgFontConfig>;

function fontKeyFor(locale: Locale): OgFontKey {
  return locale === 'ko' ? 'kr' : 'sc';
}

export function ogFontFamily(locale: Locale): string {
  return ogFonts[fontKeyFor(locale)].family;
}

/** Registers every woff2 subset of a Fontsource package as one family, reading files in parallel. */
async function registerFontPackage(renderer: Renderer, config: OgFontConfig): Promise<void> {
  // The bundler replaces `require.resolve` with a module id, so font files are read from node_modules
  // where `next build` runs and the workspace linker places the dependency.
  const dir = join(
    process.cwd(),
    'node_modules',
    '@fontsource-variable',
    config.packageName,
    'files'
  );
  const files = (await readdir(dir)).filter(file => file.endsWith('-wght-normal.woff2')).sort();
  if (files.length === 0) throw new Error(`No font files for ${config.packageName} in ${dir}`);

  const buffers = await Promise.all(files.map(file => readFile(join(dir, file))));
  for (const [rank, data] of buffers.entries()) {
    await renderer.registerFont({
      name: `${config.family} ${rank}`,
      data,
      subsetOf: config.family,
      subsetRank: rank,
    });
  }
}

const renderers = new Map<OgFontKey, Promise<Renderer>>();

export function ogRenderer(locale: Locale): Promise<Renderer> {
  const key = fontKeyFor(locale);
  const existing = renderers.get(key);
  if (existing !== undefined) return existing;

  const created = (async () => {
    const renderer = new Renderer();
    await registerFontPackage(renderer, ogFonts[key]);
    return renderer;
  })();
  renderers.set(key, created);
  return created;
}
