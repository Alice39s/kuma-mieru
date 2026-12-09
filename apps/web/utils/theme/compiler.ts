import {
  THEME_BORDER_WIDTHS,
  THEME_FONT_STACKS,
  THEME_LETTER_SPACINGS,
  THEME_RADIUS_VALUES,
  THEME_SURFACE_SHADOWS,
} from '@/constants/theme';
import type { CompiledTheme, ResolvedColorMode, ThemeConfig, ThemePalette } from '@/types/theme';
import {
  buildColorScaleVars,
  buildNeutralScaleVars,
  hexToHslChannels,
  normalizeHex,
  pickReadableForeground,
} from './color';
import { getThemePreset } from './defaults';
import { resolveMd3Theme } from './md3-engine';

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

  if (config.preset === 'md3') {
    if (config.overrides.background) {
      extraSysVars['--md-sys-color-surface'] = palette.background;
    }
    if (config.overrides.surfaceCard) {
      extraSysVars['--md-sys-color-surface-container-low'] = palette.surfaceCard;
      extraSysVars['--md-sys-color-surface-container'] = palette.surfaceElevated;
    }
    if (config.overrides.divider) {
      extraSysVars['--md-sys-color-outline-variant'] = palette.border;
    }
    if (config.overrides.primary) {
      extraSysVars['--md-sys-color-primary'] = palette.primary;
      extraSysVars['--md-sys-color-on-primary'] = palette.primaryForeground;
    }
  }

  const radiusPreset = config.geometry.radius ?? preset.style.radius;
  const surfaceStyle = config.geometry.surfaceStyle ?? preset.style.surfaceStyle;
  const borderStyle = config.geometry.borderStyle ?? preset.style.borderStyle;
  const density = config.geometry.density ?? preset.style.density;
  const monoNumeric = config.geometry.monoNumeric ?? preset.style.monoNumeric;
  const fontStyle = config.geometry.fontStyle ?? preset.style.fontStyle ?? 'sans';
  const letterSpacing = config.geometry.letterSpacing ?? preset.style.letterSpacing ?? 'normal';

  const radius = THEME_RADIUS_VALUES[radiusPreset];
  const shadows = THEME_SURFACE_SHADOWS[surfaceStyle][mode];
  const cardBorderWidth = THEME_BORDER_WIDTHS[borderStyle];
  const fontBodyStack = THEME_FONT_STACKS[fontStyle];
  const letterSpacingValue = THEME_LETTER_SPACINGS[letterSpacing];
  const shadowColorHex = preset.style.shadowTint?.[mode] ?? palette.border;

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
    '--km-shadow-color': hexToHslChannels(shadowColorHex),
    '--km-font-body': fontBodyStack,
    '--km-letter-spacing': letterSpacingValue,
    '--km-card-border-opacity':
      borderStyle === 'bold' || borderStyle === 'crisp'
        ? '1'
        : borderStyle === 'subtle'
          ? '0.68'
          : '0',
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
      'data-km-font': fontStyle,
      'data-km-tracking': letterSpacing,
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
