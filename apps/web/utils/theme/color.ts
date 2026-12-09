import {
  Blend,
  Contrast,
  Hct,
  TonalPalette,
  argbFromHex,
  blueFromArgb,
  greenFromArgb,
  hexFromArgb,
  redFromArgb,
} from '@material/material-color-utilities';

import type { ResolvedColorMode } from '@/types/theme';

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function normalizeHex(input: string): string {
  const trimmed = input.trim();
  const prefixed = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!HEX_COLOR_REGEX.test(prefixed)) {
    throw new Error(`Invalid hex color: ${input}`);
  }
  return prefixed.toLowerCase();
}

export function isValidHex(input: string): boolean {
  const trimmed = input.trim();
  const prefixed = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return HEX_COLOR_REGEX.test(prefixed);
}

/**
 * Converts a 6-digit hex color to space-separated HSL channels (`h s% l%`)
 * matching `@heroui/theme` v2 CSS variable format.
 */
export function hexToHslChannels(hex: string): string {
  const argb = argbFromHex(normalizeHex(hex));
  return argbToHslChannels(argb);
}

export function argbToHslChannels(argb: number): string {
  const r = redFromArgb(argb) / 255;
  const g = greenFromArgb(argb) / 255;
  const b = blueFromArgb(argb) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === r) {
      hue = ((g - b) / delta) % 6;
    } else if (max === g) {
      hue = (b - r) / delta + 2;
    } else {
      hue = (r - g) / delta + 4;
    }
    hue *= 60;
    if (hue < 0) {
      hue += 360;
    }
  }

  const h = Number(hue.toFixed(1));
  const s = Number((saturation * 100).toFixed(1));
  const l = Number((lightness * 100).toFixed(1));

  return `${h} ${s}% ${l}%`;
}

export function argbToHex(argb: number): string {
  return hexFromArgb(argb).toLowerCase();
}

export function contrastRatio(hexA: string, hexB: string): number {
  const toneA = Hct.fromInt(argbFromHex(normalizeHex(hexA))).tone;
  const toneB = Hct.fromInt(argbFromHex(normalizeHex(hexB))).tone;
  return Number(Contrast.ratioOfTones(toneA, toneB).toFixed(2));
}

export function pickReadableForeground(backgroundHex: string): string {
  const bgTone = Hct.fromInt(argbFromHex(normalizeHex(backgroundHex))).tone;
  const lightContrast = Contrast.ratioOfTones(bgTone, 98);
  const darkContrast = Contrast.ratioOfTones(bgTone, 10);
  return lightContrast >= darkContrast ? '#fafafa' : '#11181c';
}

/**
 * Adjusts foreground tone along its HCT hue/chroma axis until it meets
 * the target WCAG contrast ratio against `backgroundHex`.
 */
export function ensureContrastHex(
  foregroundHex: string,
  backgroundHex: string,
  minRatio = 4.5
): string {
  const fgHct = Hct.fromInt(argbFromHex(normalizeHex(foregroundHex)));
  const bgHct = Hct.fromInt(argbFromHex(normalizeHex(backgroundHex)));

  if (Contrast.ratioOfTones(fgHct.tone, bgHct.tone) >= minRatio) {
    return normalizeHex(foregroundHex);
  }

  const preferLighter = bgHct.tone < 50;
  const primaryTone = preferLighter
    ? Contrast.lighter(bgHct.tone, minRatio)
    : Contrast.darker(bgHct.tone, minRatio);

  if (primaryTone >= 0) {
    return argbToHex(Hct.from(fgHct.hue, fgHct.chroma, primaryTone).toInt());
  }

  const fallbackTone = preferLighter
    ? Contrast.darker(bgHct.tone, minRatio)
    : Contrast.lighter(bgHct.tone, minRatio);

  if (fallbackTone >= 0) {
    return argbToHex(Hct.from(fgHct.hue, fgHct.chroma, fallbackTone).toInt());
  }

  return pickReadableForeground(backgroundHex);
}

export function harmonizeHex(designHex: string, sourceHex: string): string {
  const harmonized = Blend.harmonize(
    argbFromHex(normalizeHex(designHex)),
    argbFromHex(normalizeHex(sourceHex))
  );
  return argbToHex(harmonized);
}

const LIGHT_SCALE_TONES: Record<string, number> = {
  '50': 96,
  '100': 91,
  '200': 82,
  '300': 72,
  '400': 60,
  '500': 48,
  '600': 38,
  '700': 30,
  '800': 22,
  '900': 14,
};

const DARK_SCALE_TONES: Record<string, number> = {
  '50': 12,
  '100': 18,
  '200': 26,
  '300': 36,
  '400': 48,
  '500': 62,
  '600': 72,
  '700': 82,
  '800': 90,
  '900': 96,
};

/**
 * Generates HeroUI 50..900 + DEFAULT/foreground HSL variables from a base hex color.
 */
export function buildColorScaleVars(
  tokenName: string,
  baseHex: string,
  mode: ResolvedColorMode,
  explicitForegroundHex?: string
): Record<string, string> {
  const normalized = normalizeHex(baseHex);
  const argb = argbFromHex(normalized);
  const palette = TonalPalette.fromInt(argb);
  const tones = mode === 'dark' ? DARK_SCALE_TONES : LIGHT_SCALE_TONES;

  const vars: Record<string, string> = {
    [`--heroui-${tokenName}`]: hexToHslChannels(normalized),
    [`--heroui-${tokenName}-foreground`]: hexToHslChannels(
      explicitForegroundHex ?? pickReadableForeground(normalized)
    ),
  };

  for (const [step, tone] of Object.entries(tones)) {
    const stepHex = step === '500' ? normalized : argbToHex(palette.tone(tone));
    vars[`--heroui-${tokenName}-${step}`] = hexToHslChannels(stepHex);
  }

  return vars;
}

/**
 * Generates HeroUI neutral `default` / `foreground` scales from background & text colors.
 */
export function buildNeutralScaleVars(
  backgroundHex: string,
  foregroundHex: string,
  surfaceElevatedHex: string,
  borderHex: string,
  mutedForegroundHex: string
): Record<string, string> {
  const bgHct = Hct.fromInt(argbFromHex(normalizeHex(backgroundHex)));
  const fgHct = Hct.fromInt(argbFromHex(normalizeHex(foregroundHex)));
  const palette = TonalPalette.fromHueAndChroma(bgHct.hue, Math.min(bgHct.chroma, 12));

  const interpolateTone = (ratio: number) =>
    Math.max(0, Math.min(100, bgHct.tone + (fgHct.tone - bgHct.tone) * ratio));

  const defaultMap: Record<string, string> = {
    '50': argbToHex(palette.tone(interpolateTone(0.06))),
    '100': normalizeHex(surfaceElevatedHex),
    '200': normalizeHex(borderHex),
    '300': argbToHex(palette.tone(interpolateTone(0.28))),
    '400': argbToHex(palette.tone(interpolateTone(0.45))),
    '500': normalizeHex(mutedForegroundHex),
    '600': argbToHex(palette.tone(interpolateTone(0.68))),
    '700': argbToHex(palette.tone(interpolateTone(0.8))),
    '800': argbToHex(palette.tone(interpolateTone(0.9))),
    '900': normalizeHex(foregroundHex),
  };

  const vars: Record<string, string> = {
    '--heroui-default': hexToHslChannels(defaultMap['300']),
    '--heroui-default-foreground': hexToHslChannels(foregroundHex),
  };

  for (const [step, hex] of Object.entries(defaultMap)) {
    vars[`--heroui-default-${step}`] = hexToHslChannels(hex);
    vars[`--heroui-foreground-${step}`] = hexToHslChannels(hex);
  }

  return vars;
}
