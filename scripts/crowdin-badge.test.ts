/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import {
  getAccentColor,
  parseCrowdinProgress,
  parseOutDirArg,
  README_BADGE_VARIANTS,
  renderLocalizationBanner,
} from './crowdin-badge';

describe('scripts/crowdin-badge', () => {
  test('uses approvalProgress so unapproved MT and OpenCC translations are excluded', () => {
    const progress = parseCrowdinProgress({
      data: [
        { data: { languageId: 'fr', approvalProgress: 11 } },
        { data: { languageId: 'pt-BR', approvalProgress: 11 } },
        { data: { languageId: 'ru', approvalProgress: 11 } },
        { data: { languageId: 'zh-HK', approvalProgress: 0 } },
        { data: { languageId: 'zh-TW', approvalProgress: 0 } },
        { data: { languageId: 'zh-CN', approvalProgress: 57 } },
        { data: { languageId: 'ja', approvalProgress: 58 } },
        { data: { languageId: 'ko', approvalProgress: 93 } },
      ],
    });

    expect(progress).toEqual([
      { locale: 'zh-CN', approvedPercent: 57 },
      { locale: 'zh-HK', approvedPercent: 0 },
      { locale: 'zh-TW', approvedPercent: 0 },
      { locale: 'ja', approvedPercent: 58 },
      { locale: 'ko', approvedPercent: 93 },
      { locale: 'fr', approvedPercent: 11 },
      { locale: 'pt-BR', approvedPercent: 11 },
      { locale: 'ru', approvedPercent: 11 },
    ]);
  });

  test('throws on malformed Crowdin progress payload', () => {
    expect(() => parseCrowdinProgress({})).toThrow('missing data array');
  });

  test('selects aurora accent colors by progress threshold', () => {
    expect(getAccentColor(93)).toBe('#89ffd3');
    expect(getAccentColor(57)).toBe('#8beaff');
    expect(getAccentColor(0)).toBe('#bba1ff');
  });

  test('renders Crowdin icon SVG and skips zero-width progress fill bars', () => {
    const progress = parseCrowdinProgress({
      data: [
        { data: { languageId: 'zh-CN', approvalProgress: 57 } },
        { data: { languageId: 'zh-HK', approvalProgress: 0 } },
        { data: { languageId: 'zh-TW', approvalProgress: 0 } },
        { data: { languageId: 'ja', approvalProgress: 58 } },
        { data: { languageId: 'ko', approvalProgress: 93 } },
        { data: { languageId: 'fr', approvalProgress: 11 } },
        { data: { languageId: 'pt-BR', approvalProgress: 11 } },
        { data: { languageId: 'ru', approvalProgress: 11 } },
      ],
    });

    const svg = renderLocalizationBanner(progress, README_BADGE_VARIANTS.en);
    expect(svg).toContain('viewBox="0 0 1200 104"');
    expect(svg).toContain('M16.119 17.793');
    expect(svg).toContain('MT &amp; OpenCC excluded');
    expect(svg).toContain('>zh-HK</text>');
    expect(svg).toContain('>0%</text>');
    expect(svg).not.toContain('width="0"');
  });

  test('parses --out-dir flag formats cleanly', () => {
    expect(parseOutDirArg(['--out-dir', 'out/badges'])).toEndWith('/out/badges');
    expect(parseOutDirArg(['--out-dir=out/badges'])).toEndWith('/out/badges');
    expect(() => parseOutDirArg(['--out-dir'])).toThrow('--out-dir requires a directory path');
  });
});
