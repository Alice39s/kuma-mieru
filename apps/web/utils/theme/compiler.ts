import { getThemePreset } from '@/config/theme-presets';
import type {
  BorderStyle,
  CompiledTheme,
  RadiusPreset,
  ResolvedColorMode,
  SurfaceStyle,
  ThemeConfig,
  ThemePalette,
} from '@/types/theme';
import {
  buildColorScaleVars,
  buildNeutralScaleVars,
  hexToHslChannels,
  normalizeHex,
  pickReadableForeground,
} from './color';
import { resolveMd3Theme } from './md3-engine';

const RADIUS_VALUES: Record<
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

const SURFACE_SHADOWS: Record<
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

const BORDER_WIDTHS: Record<BorderStyle, string> = {
  none: '0px',
  subtle: '1px',
  crisp: '1px',
};

function applyPaletteOverrides(base: ThemePalette, config: ThemeConfig): ThemePalette {
  const { overrides } = config;
  const primary = overrides.primary ? normalizeHex(overrides.primary) : base.primary;
  const primaryForeground = overrides.primary
    ? pickReadableForeground(primary)
    : base.primaryForeground;

  return {
    ...base,
    background: overrides.background ? normalizeHex(overrides.background) : base.background,
    surfaceCard: overrides.surfaceCard ? normalizeHex(overrides.surfaceCard) : base.surfaceCard,
    foreground: overrides.foreground ? normalizeHex(overrides.foreground) : base.foreground,
    border: overrides.divider ? normalizeHex(overrides.divider) : base.border,
    primary,
    primaryForeground,
    focus: overrides.primary ? primary : base.focus,
    statusUp: overrides.statusUp ? normalizeHex(overrides.statusUp) : base.statusUp,
    statusDown: overrides.statusDown ? normalizeHex(overrides.statusDown) : base.statusDown,
    statusPending: overrides.statusPending
      ? normalizeHex(overrides.statusPending)
      : base.statusPending,
    statusMaintenance: overrides.statusMaintenance
      ? normalizeHex(overrides.statusMaintenance)
      : base.statusMaintenance,
  };
}

export function compileTheme(config: ThemeConfig, mode: ResolvedColorMode): CompiledTheme {
  const preset = getThemePreset(config.preset);
  let basePalette: ThemePalette;
  let extraSysVars: Record<string, string> = {};

  if (config.preset === 'md3') {
    const md3 = resolveMd3Theme(config.md3, mode);
    basePalette = md3.palette;
    extraSysVars = md3.sysVars;
  } else {
    const presetPalettes = preset.palettes;
    if (!presetPalettes) {
      throw new Error(`Theme preset "${config.preset}" is missing palette definitions`);
    }
    basePalette = presetPalettes[mode];
  }

  const palette = applyPaletteOverrides(basePalette, config);

  const radiusPreset = config.geometry.radius ?? preset.style.radius;
  const surfaceStyle = config.geometry.surfaceStyle ?? preset.style.surfaceStyle;
  const borderStyle = config.geometry.borderStyle ?? preset.style.borderStyle;
  const density = config.geometry.density ?? preset.style.density;
  const monoNumeric = config.geometry.monoNumeric ?? preset.style.monoNumeric;

  const radius = RADIUS_VALUES[radiusPreset];
  const shadows = SURFACE_SHADOWS[surfaceStyle][mode];
  const cardBorderWidth = BORDER_WIDTHS[borderStyle];

  const variables: Record<string, string> = {
    ...extraSysVars,
    // HeroUI v2 core surface & divider variables (space-separated HSL channels)
    '--heroui-background': hexToHslChannels(palette.background),
    '--heroui-foreground': hexToHslChannels(palette.foreground),
    '--heroui-content1': hexToHslChannels(palette.surfaceCard),
    '--heroui-content1-foreground': hexToHslChannels(palette.foreground),
    '--heroui-content2': hexToHslChannels(palette.surfaceElevated),
    '--heroui-content2-foreground': hexToHslChannels(palette.foreground),
    '--heroui-content3': hexToHslChannels(palette.surfacePopover),
    '--heroui-content3-foreground': hexToHslChannels(palette.foreground),
    '--heroui-content4': hexToHslChannels(palette.surfaceActive),
    '--heroui-content4-foreground': hexToHslChannels(palette.foreground),
    '--heroui-divider': hexToHslChannels(palette.border),
    '--heroui-focus': hexToHslChannels(palette.focus),
    '--heroui-overlay': mode === 'dark' ? '0 0% 0%' : '222 47% 11%',

    // Neutral & semantic scales
    ...buildNeutralScaleVars(
      palette.background,
      palette.foreground,
      palette.surfaceElevated,
      palette.border,
      palette.mutedForeground
    ),
    ...buildColorScaleVars('primary', palette.primary, mode, palette.primaryForeground),
    ...buildColorScaleVars('secondary', palette.secondary, mode, palette.secondaryForeground),
    ...buildColorScaleVars('success', palette.statusUp, mode),
    ...buildColorScaleVars('danger', palette.statusDown, mode),
    ...buildColorScaleVars('warning', palette.statusPending, mode),

    // HeroUI layout & shadow tokens
    '--heroui-radius-small': radius.small,
    '--heroui-radius-medium': radius.medium,
    '--heroui-radius-large': radius.large,
    '--heroui-box-shadow-small': shadows.small,
    '--heroui-box-shadow-medium': shadows.medium,
    '--heroui-box-shadow-large': shadows.large,

    // Kuma Mieru semantic tokens (HSL channels for opacity compositing + direct values)
    '--km-surface-page': hexToHslChannels(palette.background),
    '--km-surface-card': hexToHslChannels(palette.surfaceCard),
    '--km-surface-elevated': hexToHslChannels(palette.surfaceElevated),
    '--km-surface-popover': hexToHslChannels(palette.surfacePopover),
    '--km-surface-active': hexToHslChannels(palette.surfaceActive),
    '--km-text-primary': hexToHslChannels(palette.foreground),
    '--km-text-muted': hexToHslChannels(palette.mutedForeground),
    '--km-border-subtle': hexToHslChannels(palette.border),
    '--km-accent': hexToHslChannels(palette.primary),
    '--km-accent-foreground': hexToHslChannels(palette.primaryForeground),
    '--km-status-up': hexToHslChannels(palette.statusUp),
    '--km-status-down': hexToHslChannels(palette.statusDown),
    '--km-status-pending': hexToHslChannels(palette.statusPending),
    '--km-status-maintenance': hexToHslChannels(palette.statusMaintenance),
    '--km-status-unknown': hexToHslChannels(palette.statusUnknown),

    // Geometry & material tokens
    '--km-radius-card': radius.card,
    '--km-radius-control': radius.control,
    '--km-card-border-width': cardBorderWidth,
    '--km-card-shadow': shadows.small,
    '--km-popover-shadow': shadows.medium,
    '--km-modal-shadow': shadows.large,
    '--km-card-border-opacity':
      borderStyle === 'crisp' ? '1' : borderStyle === 'subtle' ? '0.68' : '0',
  };

  return {
    preset: config.preset,
    mode,
    variables,
    attributes: {
      'data-km-preset': config.preset,
      'data-km-surface': surfaceStyle,
      'data-km-border': borderStyle,
      'data-km-density': density,
      'data-km-radius': radiusPreset,
      'data-km-numeric': monoNumeric ? 'mono' : 'sans',
    },
    themeColor: palette.background,
    resolvedPalette: palette,
  };
}

export function formatCompiledThemeCss(config: ThemeConfig, customCss?: string): string {
  const light = compileTheme(config, 'light');
  const dark = compileTheme(config, 'dark');

  const formatBlock = (selector: string, vars: Record<string, string>) => {
    const lines = Object.entries(vars).map(([key, value]) => `  ${key}: ${value};`);
    return `${selector} {\n${lines.join('\n')}\n}`;
  };

  const parts = [
    `/* Kuma Mieru Theme Export: ${config.preset} */`,
    formatBlock(':root', light.variables),
    formatBlock('.dark', dark.variables),
  ];

  if (customCss?.trim()) {
    parts.push(`/* Custom CSS */\n${customCss.trim()}`);
  }

  return parts.join('\n\n');
}
