import type {
  BorderStyle,
  CustomCssSnippet,
  Md3Options,
  RadiusPreset,
  SurfaceStyle,
  ThemeDeploymentConfig,
  ThemePresetId,
} from '@/types/theme';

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

export const QUICK_THEME_PRESET_IDS: readonly ThemePresetId[] = [
  'default',
  'md3',
  'catppuccin',
  'dracula',
  'everforest',
  'gruvbox-material',
  'nord',
  'tokyo-night',
  'vesper',
];

export const COLOR_MODES = ['light', 'dark', 'system'] as const;
export const MD3_SCHEME_VARIANTS = ['tonal-spot', 'fidelity', 'expressive', 'neutral'] as const;
export const MD3_CONTRAST_LEVELS = [0, 0.5, 1] as const;
export const SURFACE_STYLES = ['flat', 'soft', 'elevated'] as const;
export const DENSITY_MODES = ['compact', 'default', 'relaxed'] as const;
export const BORDER_STYLES = ['none', 'subtle', 'crisp'] as const;
export const RADIUS_PRESETS = ['sharp', 'subtle', 'rounded', 'pill'] as const;
export const THEME_ACCESS_MODES = ['locked', 'demo', 'admin'] as const;

export const HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{6})$/;

export const CUSTOM_CSS_MAX_BYTES = 32_768;
export const CUSTOM_CSS_MAX_RULES = 500;
export const CUSTOM_CSS_MAX_DEPTH = 10;
export const MAX_THEME_UNDO_HISTORY = 24;

export const THEME_ADMIN_DRAFT_SESSION_KEY = 'km-theme-admin-draft-v1';

export const THEME_QUERY_PARAMS = {
  share: 't',
  safe: 'safe',
  theme: 'theme',
} as const;

export const THEME_STYLE_IDS = {
  server: 'km-server-custom-css',
  upstream: 'km-upstream-custom-css',
  user: 'km-user-custom-css',
} as const;

export const THEME_ENV_KEYS = {
  defaultTheme: 'KUMA_MIERU_DEFAULT_THEME',
  md3Seed: 'KUMA_MIERU_MD3_SEED',
  md3Variant: 'KUMA_MIERU_MD3_VARIANT',
  md3Contrast: 'KUMA_MIERU_MD3_CONTRAST',
  md3HarmonizeStatus: 'KUMA_MIERU_MD3_HARMONIZE_STATUS',
  overrides: 'KUMA_MIERU_THEME_OVERRIDES',
  geometry: 'KUMA_MIERU_THEME_GEOMETRY',
  customCss: 'KUMA_MIERU_CUSTOM_CSS',
  allowUpstreamCustomCss: 'KUMA_MIERU_ALLOW_UPSTREAM_CUSTOM_CSS',
  demoMode: 'KUMA_MIERU_THEME_DEMO_MODE',
} as const;

export const DEFAULT_MD3_OPTIONS: Md3Options = {
  seedColor: '#3b82f6',
  variant: 'tonal-spot',
  contrast: 0,
  harmonizeStatus: true,
};

export const MD3_SEED_SWATCHES = [
  '#3b82f6',
  '#6750a4',
  '#006a6a',
  '#2e7d32',
  '#b45309',
  '#be123c',
  '#475569',
  '#0f766e',
] as const;

export const DEFAULT_THEME_DEPLOYMENT_CONFIG: ThemeDeploymentConfig = {
  defaultPreset: 'default',
  md3Seed: '#3b82f6',
  md3Variant: 'tonal-spot',
  customCss: '',
  allowUpstreamCustomCss: false,
};

export const LIGHT_SCALE_TONES: Record<string, number> = {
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

export const DARK_SCALE_TONES: Record<string, number> = {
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

export const MD3_BASE_STATUS_COLORS = {
  light: {
    up: '#15803d',
    down: '#ba1a1a',
    pending: '#b45309',
    maintenance: '#1d4ed8',
    unknown: '#64748b',
  },
  dark: {
    up: '#4ade80',
    down: '#ffb4ab',
    pending: '#fbbf24',
    maintenance: '#93c5fd',
    unknown: '#94a3b8',
  },
} as const;

export const THEME_RADIUS_VALUES: Record<
  RadiusPreset,
  { small: string; medium: string; large: string; card: string; control: string }
> = {
  sharp: {
    small: '4px',
    medium: '6px',
    large: '8px',
    card: '6px',
    control: '6px',
  },
  subtle: {
    small: '6px',
    medium: '8px',
    large: '12px',
    card: '10px',
    control: '8px',
  },
  rounded: {
    small: '8px',
    medium: '12px',
    large: '16px',
    card: '14px',
    control: '12px',
  },
  pill: {
    small: '8px',
    medium: '12px',
    large: '16px',
    card: '16px',
    control: '9999px',
  },
};

export const THEME_SURFACE_SHADOWS: Record<
  SurfaceStyle,
  {
    light: { small: string; medium: string; large: string };
    dark: { small: string; medium: string; large: string };
  }
> = {
  flat: {
    light: {
      small: 'none',
      medium: '0 2px 6px 2px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.14)',
      large: '0 4px 12px 3px rgba(0, 0, 0, 0.12), 0 1px 3px 0 rgba(0, 0, 0, 0.18)',
    },
    dark: {
      small: 'none',
      medium: '0 2px 8px 2px rgba(0, 0, 0, 0.34), 0 1px 3px 0 rgba(0, 0, 0, 0.44)',
      large: '0 6px 18px 4px rgba(0, 0, 0, 0.44), 0 2px 6px 0 rgba(0, 0, 0, 0.5)',
    },
  },
  soft: {
    light: {
      small: '0 1px 2px 0 rgba(15, 23, 42, 0.06), 0 1px 3px 0 rgba(15, 23, 42, 0.04)',
      medium: '0 4px 14px -2px rgba(15, 23, 42, 0.08), 0 2px 6px -2px rgba(15, 23, 42, 0.05)',
      large: '0 12px 28px -6px rgba(15, 23, 42, 0.12), 0 4px 10px -4px rgba(15, 23, 42, 0.06)',
    },
    dark: {
      small: '0 1px 3px 0 rgba(0, 0, 0, 0.32)',
      medium: '0 6px 18px -2px rgba(0, 0, 0, 0.45)',
      large: '0 14px 32px -4px rgba(0, 0, 0, 0.56)',
    },
  },
  elevated: {
    light: {
      small: '0 2px 8px -1px rgba(15, 23, 42, 0.09), 0 1px 3px 0 rgba(15, 23, 42, 0.06)',
      medium: '0 8px 24px -4px rgba(15, 23, 42, 0.13), 0 2px 8px -2px rgba(15, 23, 42, 0.08)',
      large: '0 18px 40px -8px rgba(15, 23, 42, 0.18), 0 6px 14px -4px rgba(15, 23, 42, 0.1)',
    },
    dark: {
      small: '0 3px 12px -1px rgba(0, 0, 0, 0.46), 0 1px 3px 0 rgba(0, 0, 0, 0.4)',
      medium: '0 10px 28px -4px rgba(0, 0, 0, 0.58), 0 4px 10px -2px rgba(0, 0, 0, 0.45)',
      large: '0 20px 44px -6px rgba(0, 0, 0, 0.68)',
    },
  },
};

export const THEME_BORDER_WIDTHS: Record<BorderStyle, string> = {
  none: '0px',
  subtle: '1px',
  crisp: '1px',
};

export const BLOCKED_CSS_AT_RULES = new Set(['import', 'charset', 'namespace']);
export const BLOCKED_CSS_PROPERTIES = new Set(['behavior', '-moz-binding']);

export const DANGEROUS_CSS_VALUE_PATTERNS: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  { pattern: /javascript\s*:/i, reason: 'javascript: URLs are not allowed in Custom CSS' },
  { pattern: /vbscript\s*:/i, reason: 'vbscript: URLs are not allowed in Custom CSS' },
  {
    pattern: /data\s*:\s*text\/html/i,
    reason: 'data:text/html URLs are not allowed in Custom CSS',
  },
  { pattern: /expression\s*\(/i, reason: 'Legacy CSS expression() is not allowed' },
  { pattern: /-moz-binding\s*:/i, reason: 'Legacy -moz-binding is not allowed' },
];

export const EXTERNAL_CSS_URL_PATTERN = /url\(\s*['"]?\s*(?:https?:|\/\/)/i;

export const THEME_PLAYGROUND_EXCLUSION =
  ':not([data-theme-playground]):not([data-theme-playground] *)';

export const ROOT_CSS_SELECTOR_PATTERN = /^(?::root|html|body)(?:$|[.#[:\s>+~])/;

export const CUSTOM_CSS_SNIPPETS: readonly CustomCssSnippet[] = [
  {
    id: 'glass-cards',
    labelKey: 'playground.snippets.glassCards',
    code: `/* Translucent monitor cards */
.km-monitor-card {
  background-color: hsl(var(--km-surface-card) / 0.78);
  backdrop-filter: blur(12px);
}`,
  },
  {
    id: 'pill-bars',
    labelKey: 'playground.snippets.pillBars',
    code: `/* Taller rounded heartbeat bars */
.km-status-block {
  height: 18px;
  border-radius: 9999px;
}`,
  },
  {
    id: 'compact-header',
    labelKey: 'playground.snippets.compactHeader',
    code: `/* Tighter spacing on status groups */
.km-group-section {
  gap: 0.75rem;
}`,
  },
  {
    id: 'hide-footer',
    labelKey: 'playground.snippets.hideFooter',
    code: `/* Minimal footer hide */
footer {
  display: none;
}`,
  },
];

export const CUSTOM_CSS_COMPLETION_TOKENS: readonly string[] = [
  '--heroui-background',
  '--heroui-foreground',
  '--heroui-content1',
  '--heroui-content2',
  '--heroui-content3',
  '--heroui-content4',
  '--heroui-divider',
  '--heroui-primary',
  '--heroui-secondary',
  '--heroui-success',
  '--heroui-warning',
  '--heroui-danger',
  '--heroui-radius-small',
  '--heroui-radius-medium',
  '--heroui-radius-large',
  '--km-surface-page',
  '--km-surface-card',
  '--km-surface-elevated',
  '--km-surface-popover',
  '--km-text-primary',
  '--km-text-muted',
  '--km-border-subtle',
  '--km-accent',
  '--km-status-up',
  '--km-status-down',
  '--km-status-pending',
  '--km-status-maintenance',
  '--km-status-unknown',
  '--km-radius-card',
  '--km-radius-control',
  '--km-card-border-width',
  '--km-card-shadow',
  '--md-sys-color-primary',
  '--md-sys-color-surface',
  '--md-sys-color-surface-container-low',
  '--md-sys-color-surface-container',
  '--md-sys-color-surface-container-high',
  '--md-sys-color-outline-variant',
];

export const KM_CSS_CLASS_COMPLETIONS: ReadonlyArray<{ label: string; detail: string }> = [
  { label: '.km-monitor-card', detail: 'Monitor card container' },
  { label: '.km-card-body', detail: 'Monitor card inner body' },
  { label: '.km-surface-panel', detail: 'Alert and toolbar panel' },
  { label: '.km-status-banner', detail: 'Top system status banner' },
  { label: '.km-status-block', detail: 'Individual heartbeat bar' },
  { label: '.km-group-section', detail: 'Monitor group section' },
  { label: '.km-numeric', detail: 'Tabular metric numbers' },
  { label: '.km-control-pill', detail: 'Primary toolbar buttons' },
];
