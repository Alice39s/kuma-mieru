import type { ReactNode } from 'react';

import type {
  BORDER_STYLES,
  CARD_VIEW_MODES,
  COLOR_MODES,
  DENSITY_MODES,
  FONT_STYLES,
  LETTER_SPACINGS,
  MD3_CONTRAST_LEVELS,
  MD3_SCHEME_VARIANTS,
  RADIUS_PRESETS,
  SURFACE_STYLES,
  THEME_ACCESS_MODES,
  THEME_PRESET_CATEGORIES,
  THEME_PRESET_IDS,
} from '@/constants/theme';
import type { AdminUnlockResult } from '@/types/admin';

export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];
export type ThemePresetCategory = (typeof THEME_PRESET_CATEGORIES)[number];
export type ColorMode = (typeof COLOR_MODES)[number];
export type ResolvedColorMode = 'light' | 'dark';
export type Md3SchemeVariant = (typeof MD3_SCHEME_VARIANTS)[number];
export type Md3ContrastLevel = (typeof MD3_CONTRAST_LEVELS)[number];
export type SurfaceStyle = (typeof SURFACE_STYLES)[number];
export type DensityMode = (typeof DENSITY_MODES)[number];
export type BorderStyle = (typeof BORDER_STYLES)[number];
export type RadiusPreset = (typeof RADIUS_PRESETS)[number];
export type FontStyle = (typeof FONT_STYLES)[number];
export type LetterSpacing = (typeof LETTER_SPACINGS)[number];
export type CardViewMode = (typeof CARD_VIEW_MODES)[number];
export type ThemeAccessMode = (typeof THEME_ACCESS_MODES)[number];
export type PlaygroundTabId = 'presets' | 'md3' | 'tokens' | 'css' | 'share';

export interface Md3Options {
  seedColor: string;
  variant: Md3SchemeVariant;
  contrast: Md3ContrastLevel;
  harmonizeStatus: boolean;
}

export interface ThemeTokenOverrides {
  background?: string;
  surfaceCard?: string;
  foreground?: string;
  primary?: string;
  divider?: string;
  statusUp?: string;
  statusDown?: string;
  statusPending?: string;
  statusMaintenance?: string;
}

export interface ThemeGeometryOverrides {
  radius?: RadiusPreset;
  surfaceStyle?: SurfaceStyle;
  borderStyle?: BorderStyle;
  density?: DensityMode;
  monoNumeric?: boolean;
  fontStyle?: FontStyle;
  letterSpacing?: LetterSpacing;
  cardView?: CardViewMode;
}

export interface CustomCssConfig {
  enabled: boolean;
  code: string;
}

export interface ThemeConfig {
  version: 1;
  preset: ThemePresetId;
  md3: Md3Options;
  overrides: ThemeTokenOverrides;
  geometry: ThemeGeometryOverrides;
  customCss: CustomCssConfig;
}

export interface ThemeDeploymentConfig {
  defaultPreset: ThemePresetId;
  md3Seed: string;
  md3Variant: Md3SchemeVariant;
  md3Contrast?: Md3ContrastLevel;
  md3HarmonizeStatus?: boolean;
  overrides?: ThemeTokenOverrides;
  geometry?: ThemeGeometryOverrides;
  customCss: string;
  allowUpstreamCustomCss: boolean;
}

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
  fontStyle?: FontStyle;
  letterSpacing?: LetterSpacing;
  cardView?: CardViewMode;
  shadowTint?: {
    light: string;
    dark: string;
  };
}

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  category: ThemePresetCategory;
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
    'data-km-font': FontStyle;
    'data-km-tracking': LetterSpacing;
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

export interface CustomCssSnippet {
  id: string;
  labelKey: string;
  code: string;
}

export interface Md3ResolvedResult {
  palette: ThemePalette;
  sysVars: Record<string, string>;
}

export interface ThemeBootSnapshot {
  light: {
    variables: Record<string, string>;
    attributes: CompiledTheme['attributes'];
    themeColor: string;
  };
  dark: {
    variables: Record<string, string>;
    attributes: CompiledTheme['attributes'];
    themeColor: string;
  };
}

export interface ThemeSystemContextValue {
  config: ThemeConfig;
  deployment: ThemeDeploymentConfig;
  resolvedMode: ResolvedColorMode;
  compiled: CompiledTheme;
  isAdminEnabled: boolean;
  isAdminAuthenticated: boolean;
  isDemoMode: boolean;
  canCustomizeTheme: boolean;
  themeAccessMode: ThemeAccessMode;
  adminExpiresAt: number | null;
  isUnlockModalOpen: boolean;
  isPlaygroundOpen: boolean;
  activeTab: PlaygroundTabId;
  isSafeMode: boolean;
  isSharePreview: boolean;
  shareError: string | null;
  cssDiagnostics: CustomCssDiagnostic[];
  upstreamCssDiagnostics: CustomCssDiagnostic[];
  hasUpstreamCss: boolean;
  canUndo: boolean;
  openUnlockModal: () => void;
  closeUnlockModal: () => void;
  unlockAdmin: (token: string) => Promise<AdminUnlockResult>;
  lockAdmin: () => Promise<void>;
  openPlayground: (tab?: PlaygroundTabId) => void;
  closePlayground: () => void;
  togglePlayground: () => void;
  setActiveTab: (tab: PlaygroundTabId) => void;
  setPreset: (preset: ThemePresetId) => void;
  updateMd3: (patch: Partial<Md3Options>) => void;
  updateOverrides: (patch: Partial<ThemeTokenOverrides>) => void;
  clearOverrides: () => void;
  updateGeometry: (patch: Partial<ThemeGeometryOverrides>) => void;
  clearGeometry: () => void;
  setCustomCssCode: (code: string) => void;
  setCustomCssEnabled: (enabled: boolean) => void;
  replaceConfig: (next: ThemeConfig) => void;
  resetToDefault: () => void;
  undo: () => void;
  applySharePreview: () => void;
  exitSharePreview: () => void;
  exitSafeMode: () => void;
  clearCustomCssAndExitSafeMode: () => void;
  setUpstreamCustomCss: (rawCss: string) => void;
}

export interface ThemeSystemProviderProps {
  deployment?: ThemeDeploymentConfig;
  isAdminEnabled?: boolean;
  isDemoMode?: boolean;
  children: ReactNode;
}
