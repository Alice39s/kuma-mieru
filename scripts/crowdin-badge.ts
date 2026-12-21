/// <reference types="bun" />
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export interface LocaleProgress {
  locale: string;
  approvedPercent: number;
}

export interface BadgeCopy {
  lang: string;
  title: string;
  subtitle: string;
  ariaLabel: string;
}

interface RawLanguageProgressItem {
  data?: {
    languageId?: string;
    approvalProgress?: number;
  };
}

interface RawLanguageProgressPayload {
  data?: RawLanguageProgressItem[];
}

export const DEFAULT_PROJECT_ID = '962881';
export const TARGET_LOCALES = ['zh-CN', 'zh-HK', 'zh-TW', 'ja', 'ko', 'fr', 'pt-BR', 'ru'] as const;

const CROWDIN_ICON_PATH =
  'M16.119 17.793a2.619 2.619 0 0 1-1.667-.562c-.546-.436-1.004-1.09-1.018-1.858-.008-.388.414-.388.414-.388l1.018-.008c.332.008.43.47.445.586.128 1.04.717 1.495 1.168 1.702.273.123.204.513-.362.528zm-5.695-5.287L8.5 12.252c-.867-.214-.844-.982-.807-1.247a5.119 5.119 0 0 1 .814-2.125c.545-.804 1.303-1.508 2.29-2.073 1.856-1.074 4.45-1.673 7.31-1.673 2.09 0 4.256.27 4.29.27.197.025.328.213.333.437a.377.377 0 0 1-.355.393l-.92-.01c-2.902 0-4.968.394-6.506 1.248-1.527.837-2.57 2.117-3.287 4.012-.076.163-.335 1.12-1.24 1.022zm2.533 7.823c-1.44 0-2.797-.622-3.825-1.746-.87-.96-1.397-1.931-1.493-3.164-.06-.813.3-1.094.788-1.044l1.988.218c.45.092.75.34.825.854.397 2.736 2.122 3.814 3.15 4.046.18.042.292.157.283.365a.412.412 0 0 1-.322.398c-.458.074-.936.073-1.394.073zm-4.101 2.418a14.216 14.216 0 0 1-2.307-.214c-1.202-.214-2.208-.582-3.072-1.13C1.41 20.095.163 17.786.014 15.048c-.037-.65-.11-1.89 1.427-1.797.638.033 1.653.343 2.368.548.887.247 1.314.933 1.314 1.608 0 3.858 3.494 6.408 5.02 6.408.654 0 .414.701.127.779-.502.136-1.15.153-1.413.153zM3.525 11.419c-.605-.109-1.194-.358-1.768-.5C-.018 10.479.284 8.688.45 8.196c1.617-4.757 6.746-6.35 10.887-6.773 3.898-.4 7.978-.092 11.778.967.31.083 1.269.327.718.891-.35.358-1.7-.016-2.073-.041-2.23-.167-4.434-.192-6.656.15-2.349.357-4.768 1.099-6.71 2.665-.938.758-1.76 1.723-2.313 2.866-.144.3-.256.6-.354.9-.11.327-.47 1.91-2.215 1.6zm9.94.917c.332-1.488 1.81-3.848 6.385-3.686 1.05.033.57.749.052.731-2.586-.09-3.815 1.578-4.457 3.27-.219.546-.68.626-1.271.53-.415-.074-.866-.123-.71-.846Z';

export const README_BADGE_VARIANTS: Record<string, BadgeCopy> = {
  en: {
    lang: 'en',
    title: 'Help translate on Crowdin',
    subtitle: 'Proofread progress · 8 locales · MT & OpenCC excluded',
    ariaLabel: 'Crowdin proofread translation progress',
  },
  'zh-CN': {
    lang: 'zh-CN',
    title: '参与 Crowdin 本地化翻译',
    subtitle: '人工校对实时进度 · 8 种语言 · 已排除机翻与繁简转换',
    ariaLabel: 'Crowdin 人工校对翻译进度',
  },
  'zh-HK': {
    lang: 'zh-HK',
    title: '參與 Crowdin 本地化翻譯',
    subtitle: '人工校對即時進度 · 8 種語言 · 已排除機翻與繁簡轉換',
    ariaLabel: 'Crowdin 人工校對翻譯進度',
  },
  ja: {
    lang: 'ja',
    title: 'Crowdin で翻訳に参加',
    subtitle: '校正済み翻訳の進捗 · 8 言語 · 機械翻訳・OpenCC 除外',
    ariaLabel: 'Crowdin 校正済み翻訳の進捗',
  },
  ko: {
    lang: 'ko',
    title: 'Crowdin 번역에 참여하기',
    subtitle: '검수 완료 진행률 · 8개 언어 · 기계 번역·OpenCC 제외',
    ariaLabel: 'Crowdin 검수 완료 번역 진행률',
  },
  fr: {
    lang: 'fr',
    title: 'Traduire sur Crowdin',
    subtitle: 'Progression relue · 8 langues · Hors TA et OpenCC',
    ariaLabel: 'Progression des traductions relues sur Crowdin',
  },
  'pt-BR': {
    lang: 'pt-BR',
    title: 'Traduzir no Crowdin',
    subtitle: 'Progresso revisado · 8 idiomas · Sem TM nem OpenCC',
    ariaLabel: 'Progresso de traduções revisadas no Crowdin',
  },
  ru: {
    lang: 'ru',
    title: 'Перевод на Crowdin',
    subtitle: 'Проверенный прогресс · 8 языков · Без МП и OpenCC',
    ariaLabel: 'Прогресс проверенных переводов на Crowdin',
  },
};

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getAccentColor(percent: number): string {
  if (percent >= 80) return '#89ffd3';
  if (percent >= 40) return '#8beaff';
  return '#bba1ff';
}

export function parseCrowdinProgress(payload: RawLanguageProgressPayload): LocaleProgress[] {
  if (!Array.isArray(payload.data)) {
    throw new TypeError('Invalid Crowdin progress response: missing data array');
  }

  const byLocale = new Map<string, number>();
  for (const item of payload.data) {
    const languageId = item.data?.languageId;
    const approvalProgress = item.data?.approvalProgress;
    if (typeof languageId !== 'string' || typeof approvalProgress !== 'number') {
      continue;
    }
    byLocale.set(languageId, clampPercent(approvalProgress));
  }

  return TARGET_LOCALES.map(locale => ({
    locale,
    approvedPercent: byLocale.get(locale) ?? 0,
  }));
}

export async function fetchCrowdinProgress(
  token: string,
  projectId: string = DEFAULT_PROJECT_ID
): Promise<LocaleProgress[]> {
  if (!token.trim()) {
    throw new Error('CROWDIN_PERSONAL_TOKEN is required to fetch Crowdin language progress');
  }

  const url = `https://api.crowdin.com/api/v2/projects/${encodeURIComponent(projectId)}/languages/progress?limit=100`;
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Crowdin API request failed (${response.status} ${response.statusText}): ${body}`
    );
  }

  const payload = (await response.json()) as RawLanguageProgressPayload;
  return parseCrowdinProgress(payload);
}

export function renderLocalizationBanner(
  progress: readonly LocaleProgress[],
  copy: BadgeCopy
): string {
  const chipWidth = 148;
  const trackWidth = 126;

  const chips = progress
    .map((entry, index) => {
      const col = index % 4;
      const row = Math.floor(index / 4);
      const x = 500 + col * 158;
      const y = row === 0 ? 19 : 56;
      const accent = getAccentColor(entry.approvedPercent);
      const fillWidth = Math.round((entry.approvedPercent / 100) * trackWidth);

      return [
        `    <g transform="translate(${x} ${y})">`,
        `      <rect width="${chipWidth}" height="28" rx="8" fill="#0d1036" fill-opacity=".62" stroke="${accent}" stroke-opacity=".35" stroke-width="1"/>`,
        `      <text x="11" y="18" fill="#eefaff">${escapeXml(entry.locale)}</text>`,
        `      <text x="137" y="18" text-anchor="end" fill="${accent}">${entry.approvedPercent}%</text>`,
        `      <rect x="11" y="22" width="${trackWidth}" height="2.5" rx="1.2" fill="#2b2d6b"/>`,
        fillWidth > 0
          ? `      <rect x="11" y="22" width="${fillWidth}" height="2.5" rx="1.2" fill="${accent}"/>`
          : '',
        '    </g>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 104" width="1200" height="104" lang="${escapeXml(copy.lang)}" role="img" aria-label="${escapeXml(copy.ariaLabel)}">`,
    `  <title>${escapeXml(copy.title)}</title>`,
    '  <defs>',
    '    <linearGradient id="shade" x1="0" y1="0" x2="1" y2=".15">',
    '      <stop stop-color="#17194b"/>',
    '      <stop offset=".55" stop-color="#292577"/>',
    '      <stop offset="1" stop-color="#4846bc"/>',
    '    </linearGradient>',
    '    <radialGradient id="aura">',
    '      <stop stop-color="#67f9d4" stop-opacity=".24"/>',
    '      <stop offset="1" stop-color="#67f9d4" stop-opacity="0"/>',
    '    </radialGradient>',
    '  </defs>',
    '  <rect width="1200" height="104" rx="14" fill="url(#shade)"/>',
    '  <ellipse cx="980" cy="52" rx="220" ry="70" fill="url(#aura)"/>',
    '  <g transform="translate(30 30) scale(1.8333)" fill="#89ffd3">',
    `    <path d="${CROWDIN_ICON_PATH}"/>`,
    '  </g>',
    `  <text x="94" y="47" font-family="Inter,Arial,sans-serif" font-size="25" font-weight="700" letter-spacing="-.6" fill="#ffffff">${escapeXml(copy.title)}</text>`,
    `  <text x="94" y="72" font-family="Inter,Arial,sans-serif" font-size="13.5" font-weight="500" fill="#c7d5ff">${escapeXml(copy.subtitle)}</text>`,
    '  <g font-family="JetBrains Mono,ui-monospace,monospace" font-size="12" font-weight="700">',
    chips,
    '  </g>',
    '  <path d="M1142 52h32m-11-11 11 11-11 11" fill="none" stroke="#89ffd3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    '  <rect x=".75" y=".75" width="1198.5" height="102.5" rx="13.5" fill="none" stroke="#a6afff" stroke-opacity=".3" stroke-width="1.5"/>',
    '</svg>',
    '',
  ].join('\n');
}

export function parseOutDirArg(argv: readonly string[]): string {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out-dir') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error('--out-dir requires a directory path');
      }
      return resolve(value);
    }
    if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length);
      if (!value) {
        throw new Error('--out-dir= requires a directory path');
      }
      return resolve(value);
    }
  }
  return resolve('dist/badges');
}

export async function generateCrowdinBadges(outDir: string): Promise<string[]> {
  const token = process.env.CROWDIN_PERSONAL_TOKEN ?? '';
  const projectId = process.env.CROWDIN_PROJECT_ID ?? DEFAULT_PROJECT_ID;
  const progress = await fetchCrowdinProgress(token, projectId);

  await mkdir(outDir, { recursive: true });
  const writtenFiles: string[] = [];

  for (const [variant, copy] of Object.entries(README_BADGE_VARIANTS)) {
    const svg = renderLocalizationBanner(progress, copy);
    const filePath = join(outDir, `crowdin-${variant}.svg`);
    await writeFile(filePath, svg, 'utf8');
    writtenFiles.push(filePath);
  }

  const defaultCopy = README_BADGE_VARIANTS.en;
  const defaultPath = join(outDir, 'crowdin.svg');
  await writeFile(defaultPath, renderLocalizationBanner(progress, defaultCopy), 'utf8');
  writtenFiles.push(defaultPath);

  return writtenFiles;
}

if (import.meta.main) {
  const outDir = parseOutDirArg(Bun.argv.slice(2));
  const files = await generateCrowdinBadges(outDir);
  console.log(`Generated ${files.length} Crowdin badge SVGs in ${outDir}`);
}
