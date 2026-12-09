import {
  Hct,
  MaterialDynamicColors,
  SchemeExpressive,
  SchemeFidelity,
  SchemeNeutral,
  SchemeTonalSpot,
  argbFromHex,
} from '@material/material-color-utilities';

import type { Md3Options, Md3SchemeVariant, ResolvedColorMode, ThemePalette } from '@/types/theme';
import { argbToHex, ensureContrastHex, harmonizeHex, normalizeHex } from './color';

export interface Md3ResolvedResult {
  palette: ThemePalette;
  sysVars: Record<string, string>;
}

const BASE_STATUS_COLORS = {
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

function createDynamicScheme(
  seedHex: string,
  variant: Md3SchemeVariant,
  isDark: boolean,
  contrastLevel: number
) {
  const sourceHct = Hct.fromInt(argbFromHex(normalizeHex(seedHex)));

  switch (variant) {
    case 'fidelity':
      return new SchemeFidelity(sourceHct, isDark, contrastLevel);
    case 'expressive':
      return new SchemeExpressive(sourceHct, isDark, contrastLevel);
    case 'neutral':
      return new SchemeNeutral(sourceHct, isDark, contrastLevel);
    case 'tonal-spot':
    default:
      return new SchemeTonalSpot(sourceHct, isDark, contrastLevel);
  }
}

export function resolveMd3Theme(options: Md3Options, mode: ResolvedColorMode): Md3ResolvedResult {
  const isDark = mode === 'dark';
  const seedHex = normalizeHex(options.seedColor);
  const scheme = createDynamicScheme(seedHex, options.variant, isDark, options.contrast);

  const colorOf = (role: { getArgb: (s: typeof scheme) => number }) =>
    argbToHex(role.getArgb(scheme));

  const surface = colorOf(MaterialDynamicColors.surface);
  const surfaceDim = colorOf(MaterialDynamicColors.surfaceDim);
  const surfaceBright = colorOf(MaterialDynamicColors.surfaceBright);
  const surfaceContainerLowest = colorOf(MaterialDynamicColors.surfaceContainerLowest);
  const surfaceContainerLow = colorOf(MaterialDynamicColors.surfaceContainerLow);
  const surfaceContainer = colorOf(MaterialDynamicColors.surfaceContainer);
  const surfaceContainerHigh = colorOf(MaterialDynamicColors.surfaceContainerHigh);
  const surfaceContainerHighest = colorOf(MaterialDynamicColors.surfaceContainerHighest);
  const onSurface = colorOf(MaterialDynamicColors.onSurface);
  const onSurfaceVariant = colorOf(MaterialDynamicColors.onSurfaceVariant);
  const outline = colorOf(MaterialDynamicColors.outline);
  const outlineVariant = colorOf(MaterialDynamicColors.outlineVariant);
  const inverseSurface = colorOf(MaterialDynamicColors.inverseSurface);
  const inverseOnSurface = colorOf(MaterialDynamicColors.inverseOnSurface);

  const primary = colorOf(MaterialDynamicColors.primary);
  const onPrimary = colorOf(MaterialDynamicColors.onPrimary);
  const primaryContainer = colorOf(MaterialDynamicColors.primaryContainer);
  const onPrimaryContainer = colorOf(MaterialDynamicColors.onPrimaryContainer);

  const secondary = colorOf(MaterialDynamicColors.secondary);
  const onSecondary = colorOf(MaterialDynamicColors.onSecondary);
  const secondaryContainer = colorOf(MaterialDynamicColors.secondaryContainer);
  const onSecondaryContainer = colorOf(MaterialDynamicColors.onSecondaryContainer);

  const tertiary = colorOf(MaterialDynamicColors.tertiary);
  const onTertiary = colorOf(MaterialDynamicColors.onTertiary);
  const tertiaryContainer = colorOf(MaterialDynamicColors.tertiaryContainer);
  const onTertiaryContainer = colorOf(MaterialDynamicColors.onTertiaryContainer);

  const error = colorOf(MaterialDynamicColors.error);
  const onError = colorOf(MaterialDynamicColors.onError);
  const errorContainer = colorOf(MaterialDynamicColors.errorContainer);
  const onErrorContainer = colorOf(MaterialDynamicColors.onErrorContainer);

  const baseStatus = BASE_STATUS_COLORS[mode];
  const minStatusContrast = options.contrast >= 1 ? 5.5 : 4.5;

  const resolveStatus = (rawHex: string) => {
    const candidate = options.harmonizeStatus ? harmonizeHex(rawHex, seedHex) : rawHex;
    return ensureContrastHex(candidate, surfaceContainerLow, minStatusContrast);
  };

  const statusUp = resolveStatus(baseStatus.up);
  const statusDown = ensureContrastHex(error, surfaceContainerLow, minStatusContrast);
  const statusPending = resolveStatus(baseStatus.pending);
  const statusMaintenance = resolveStatus(baseStatus.maintenance);

  const sysVars: Record<string, string> = {
    '--md-sys-color-primary': primary,
    '--md-sys-color-on-primary': onPrimary,
    '--md-sys-color-primary-container': primaryContainer,
    '--md-sys-color-on-primary-container': onPrimaryContainer,
    '--md-sys-color-secondary': secondary,
    '--md-sys-color-on-secondary': onSecondary,
    '--md-sys-color-secondary-container': secondaryContainer,
    '--md-sys-color-on-secondary-container': onSecondaryContainer,
    '--md-sys-color-tertiary': tertiary,
    '--md-sys-color-on-tertiary': onTertiary,
    '--md-sys-color-tertiary-container': tertiaryContainer,
    '--md-sys-color-on-tertiary-container': onTertiaryContainer,
    '--md-sys-color-error': error,
    '--md-sys-color-on-error': onError,
    '--md-sys-color-error-container': errorContainer,
    '--md-sys-color-on-error-container': onErrorContainer,
    '--md-sys-color-surface': surface,
    '--md-sys-color-surface-dim': surfaceDim,
    '--md-sys-color-surface-bright': surfaceBright,
    '--md-sys-color-surface-container-lowest': surfaceContainerLowest,
    '--md-sys-color-surface-container-low': surfaceContainerLow,
    '--md-sys-color-surface-container': surfaceContainer,
    '--md-sys-color-surface-container-high': surfaceContainerHigh,
    '--md-sys-color-surface-container-highest': surfaceContainerHighest,
    '--md-sys-color-on-surface': onSurface,
    '--md-sys-color-on-surface-variant': onSurfaceVariant,
    '--md-sys-color-outline': outline,
    '--md-sys-color-outline-variant': outlineVariant,
    '--md-sys-color-inverse-surface': inverseSurface,
    '--md-sys-color-inverse-on-surface': inverseOnSurface,
  };

  const palette: ThemePalette = {
    background: surface,
    surfaceCard: surfaceContainerLow,
    surfaceElevated: surfaceContainer,
    surfacePopover: surfaceContainerHigh,
    surfaceActive: surfaceContainerHighest,
    foreground: onSurface,
    mutedForeground: onSurfaceVariant,
    border: outlineVariant,
    primary,
    primaryForeground: onPrimary,
    secondary,
    secondaryForeground: onSecondary,
    focus: primary,
    statusUp,
    statusDown,
    statusPending,
    statusMaintenance,
    statusUnknown: onSurfaceVariant,
  };

  return {
    palette,
    sysVars,
  };
}
