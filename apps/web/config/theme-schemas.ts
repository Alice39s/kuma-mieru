import {
  boolean,
  check,
  literal,
  object,
  optional,
  picklist,
  pipe,
  regex,
  string,
  transform,
  trim,
} from 'valibot';

import {
  BORDER_STYLES,
  CARD_VIEW_MODES,
  CUSTOM_CSS_MAX_BYTES,
  DEFAULT_MD3_OPTIONS,
  DENSITY_MODES,
  FONT_STYLES,
  HEX_COLOR_PATTERN,
  LETTER_SPACINGS,
  MD3_CONTRAST_LEVELS,
  MD3_SCHEME_VARIANTS,
  RADIUS_PRESETS,
  SURFACE_STYLES,
  THEME_PRESET_IDS,
} from '@/constants/theme';

export const hexColorSchema = pipe(
  string(),
  trim(),
  regex(HEX_COLOR_PATTERN, 'Expected a 6-digit hex color such as #3B82F6'),
  transform(value => value.toLowerCase())
);

export const md3ContrastSchema = picklist(
  MD3_CONTRAST_LEVELS,
  'Contrast level must be 0, 0.5, or 1'
);

export const md3OptionsSchema = object({
  seedColor: optional(hexColorSchema, DEFAULT_MD3_OPTIONS.seedColor),
  variant: optional(picklist(MD3_SCHEME_VARIANTS), DEFAULT_MD3_OPTIONS.variant),
  contrast: optional(md3ContrastSchema, DEFAULT_MD3_OPTIONS.contrast),
  harmonizeStatus: optional(boolean(), DEFAULT_MD3_OPTIONS.harmonizeStatus),
});

export const themeTokenOverridesSchema = object({
  background: optional(hexColorSchema),
  surfaceCard: optional(hexColorSchema),
  foreground: optional(hexColorSchema),
  primary: optional(hexColorSchema),
  divider: optional(hexColorSchema),
  statusUp: optional(hexColorSchema),
  statusDown: optional(hexColorSchema),
  statusPending: optional(hexColorSchema),
  statusMaintenance: optional(hexColorSchema),
});

export const themeGeometryOverridesSchema = object({
  radius: optional(picklist(RADIUS_PRESETS)),
  surfaceStyle: optional(picklist(SURFACE_STYLES)),
  borderStyle: optional(picklist(BORDER_STYLES)),
  density: optional(picklist(DENSITY_MODES)),
  monoNumeric: optional(boolean()),
  fontStyle: optional(picklist(FONT_STYLES)),
  letterSpacing: optional(picklist(LETTER_SPACINGS)),
  cardView: optional(picklist(CARD_VIEW_MODES)),
});

const customCssByteLengthSchema = pipe(
  string(),
  check(
    value => new TextEncoder().encode(value).length <= CUSTOM_CSS_MAX_BYTES,
    `Custom CSS exceeds maximum size (${CUSTOM_CSS_MAX_BYTES} bytes)`
  )
);

export const customCssConfigSchema = object({
  enabled: optional(boolean(), true),
  code: optional(customCssByteLengthSchema, ''),
});

export const themeConfigSchema = object({
  version: optional(literal(1), 1),
  preset: optional(picklist(THEME_PRESET_IDS), 'default'),
  md3: optional(md3OptionsSchema, DEFAULT_MD3_OPTIONS),
  overrides: optional(themeTokenOverridesSchema, {}),
  geometry: optional(themeGeometryOverridesSchema, {}),
  customCss: optional(customCssConfigSchema, { enabled: true, code: '' }),
});

export const themeDeploymentConfigSchema = object({
  defaultPreset: optional(picklist(THEME_PRESET_IDS), 'default'),
  md3Seed: optional(hexColorSchema, DEFAULT_MD3_OPTIONS.seedColor),
  md3Variant: optional(picklist(MD3_SCHEME_VARIANTS), DEFAULT_MD3_OPTIONS.variant),
  md3Contrast: optional(md3ContrastSchema),
  md3HarmonizeStatus: optional(boolean()),
  overrides: optional(themeTokenOverridesSchema),
  geometry: optional(themeGeometryOverridesSchema),
  customCss: optional(customCssByteLengthSchema, ''),
  allowUpstreamCustomCss: optional(boolean(), false),
});
