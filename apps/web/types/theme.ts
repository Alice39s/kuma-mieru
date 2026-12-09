import {
  type InferOutput,
  boolean,
  check,
  literal,
  maxLength,
  number,
  object,
  optional,
  parse,
  picklist,
  pipe,
  regex,
  string,
  transform,
  trim,
} from 'valibot';

export const THEME_PRESET_IDS = [
  'default',
  'md3',
  'catppuccin',
  'dracula',
  'everforest',
  'gruvbox-material',
  'monokai',
  'nord',
  'one-dark-pro',
  'tokyo-night',
  'solarized',
  'vesper',
] as const;

export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

export const COLOR_MODES = ['light', 'dark', 'system'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
export type ResolvedColorMode = 'light' | 'dark';

export const MD3_SCHEME_VARIANTS = ['tonal-spot', 'fidelity', 'expressive', 'neutral'] as const;
export type Md3SchemeVariant = (typeof MD3_SCHEME_VARIANTS)[number];

export const MD3_CONTRAST_LEVELS = [0, 0.5, 1] as const;
export type Md3ContrastLevel = (typeof MD3_CONTRAST_LEVELS)[number];

export const SURFACE_STYLES = ['flat', 'soft', 'elevated'] as const;
export type SurfaceStyle = (typeof SURFACE_STYLES)[number];

export const DENSITY_MODES = ['compact', 'default', 'relaxed'] as const;
export type DensityMode = (typeof DENSITY_MODES)[number];

export const BORDER_STYLES = ['none', 'subtle', 'crisp'] as const;
export type BorderStyle = (typeof BORDER_STYLES)[number];

export const RADIUS_PRESETS = ['sharp', 'subtle', 'rounded', 'pill'] as const;
export type RadiusPreset = (typeof RADIUS_PRESETS)[number];

const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{6})$/;

export const hexColorSchema = pipe(
  string(),
  trim(),
  regex(HEX_COLOR_PATTERN, 'Expected a 6-digit hex color such as #3B82F6'),
  transform(value => value.toLowerCase())
);

export const md3ContrastSchema = pipe(
  number(),
  check(
    (value): value is Md3ContrastLevel => value === 0 || value === 0.5 || value === 1,
    'Contrast level must be 0, 0.5, or 1'
  )
);

export const md3OptionsSchema = object({
  seedColor: optional(hexColorSchema, '#3b82f6'),
  variant: optional(picklist(MD3_SCHEME_VARIANTS), 'tonal-spot'),
  contrast: optional(md3ContrastSchema, 0),
  harmonizeStatus: optional(boolean(), true),
});

export type Md3Options = InferOutput<typeof md3OptionsSchema>;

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

export type ThemeTokenOverrides = InferOutput<typeof themeTokenOverridesSchema>;

export const themeGeometryOverridesSchema = object({
  radius: optional(picklist(RADIUS_PRESETS)),
  surfaceStyle: optional(picklist(SURFACE_STYLES)),
  borderStyle: optional(picklist(BORDER_STYLES)),
  density: optional(picklist(DENSITY_MODES)),
  monoNumeric: optional(boolean()),
});

export type ThemeGeometryOverrides = InferOutput<typeof themeGeometryOverridesSchema>;

export const customCssConfigSchema = object({
  enabled: optional(boolean(), true),
  code: optional(pipe(string(), maxLength(32_768)), ''),
});

export type CustomCssConfig = InferOutput<typeof customCssConfigSchema>;

export const DEFAULT_MD3_OPTIONS: Md3Options = {
  seedColor: '#3b82f6',
  variant: 'tonal-spot',
  contrast: 0,
  harmonizeStatus: true,
};

export const themeConfigSchema = object({
  version: optional(literal(1), 1),
  preset: optional(picklist(THEME_PRESET_IDS), 'default'),
  md3: optional(md3OptionsSchema, DEFAULT_MD3_OPTIONS),
  overrides: optional(themeTokenOverridesSchema, {}),
  geometry: optional(themeGeometryOverridesSchema, {}),
  customCss: optional(customCssConfigSchema, { enabled: true, code: '' }),
});

export type ThemeConfig = InferOutput<typeof themeConfigSchema>;

export const themeDeploymentConfigSchema = object({
  defaultPreset: optional(picklist(THEME_PRESET_IDS), 'default'),
  md3Seed: optional(hexColorSchema, '#3b82f6'),
  md3Variant: optional(picklist(MD3_SCHEME_VARIANTS), 'tonal-spot'),
  md3Contrast: optional(md3ContrastSchema),
  md3HarmonizeStatus: optional(boolean()),
  overrides: optional(themeTokenOverridesSchema),
  geometry: optional(themeGeometryOverridesSchema),
  customCss: optional(pipe(string(), maxLength(32_768)), ''),
  allowUpstreamCustomCss: optional(boolean(), false),
});

export type ThemeDeploymentConfig = InferOutput<typeof themeDeploymentConfigSchema>;

export interface ThemePalette {
  background: string;
  surfaceCard: string;
  surfaceElevated: string;
  surfacePopover: string;
  surfaceActive: string;
  foreground: string;
  mutedForeground: string;
  border: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  focus: string;
  statusUp: string;
  statusDown: string;
  statusPending: string;
  statusMaintenance: string;
  statusUnknown: string;
}

export interface ThemeStyleProfile {
  radius: RadiusPreset;
  surfaceStyle: SurfaceStyle;
  borderStyle: BorderStyle;
  density: DensityMode;
  monoNumeric: boolean;
}

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  category: 'system' | 'classic';
  darkFirst?: boolean;
  descriptionKey: string;
  style: ThemeStyleProfile;
  shikiTheme: {
    light: string;
    dark: string;
  };
  palettes?: {
    light: ThemePalette;
    dark: ThemePalette;
  };
}

export interface CompiledTheme {
  preset: ThemePresetId;
  mode: ResolvedColorMode;
  variables: Record<string, string>;
  attributes: {
    'data-km-preset': ThemePresetId;
    'data-km-surface': SurfaceStyle;
    'data-km-border': BorderStyle;
    'data-km-density': DensityMode;
    'data-km-radius': RadiusPreset;
    'data-km-numeric': 'mono' | 'sans';
  };
  themeColor: string;
  resolvedPalette: ThemePalette;
}

export interface CustomCssDiagnostic {
  line: number;
  column: number;
  endLine?: number;
  endColumn?: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface CustomCssCompileResult {
  valid: boolean;
  css: string;
  diagnostics: CustomCssDiagnostic[];
}

export const DEFAULT_THEME_DEPLOYMENT_CONFIG: ThemeDeploymentConfig = {
  defaultPreset: 'default',
  md3Seed: '#3b82f6',
  md3Variant: 'tonal-spot',
  customCss: '',
  allowUpstreamCustomCss: false,
};

export function createDefaultThemeConfig(
  deployment: Partial<ThemeDeploymentConfig> = {},
  options?: { includeDeploymentCustomCss?: boolean }
): ThemeConfig {
  return parse(themeConfigSchema, {
    version: 1,
    preset: deployment.defaultPreset ?? 'default',
    md3: {
      seedColor: deployment.md3Seed ?? DEFAULT_MD3_OPTIONS.seedColor,
      variant: deployment.md3Variant ?? DEFAULT_MD3_OPTIONS.variant,
      contrast: deployment.md3Contrast ?? DEFAULT_MD3_OPTIONS.contrast,
      harmonizeStatus: deployment.md3HarmonizeStatus ?? DEFAULT_MD3_OPTIONS.harmonizeStatus,
    },
    overrides: deployment.overrides ?? {},
    geometry: deployment.geometry ?? {},
    customCss: {
      enabled: true,
      code: options?.includeDeploymentCustomCss ? (deployment.customCss ?? '') : '',
    },
  });
}

export const THEME_ADMIN_DRAFT_SESSION_KEY = 'km-theme-admin-draft-v1';
