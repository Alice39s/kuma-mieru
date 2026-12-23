import type { ReactNode } from 'react';

import type { AdminUnlockResult } from '@/types/admin';
import type {
  CompiledTheme,
  CustomCssDiagnostic,
  Md3Options,
  PlaygroundTabId,
  ResolvedColorMode,
  ThemeAccessMode,
  ThemeConfig,
  ThemeDeploymentConfig,
  ThemeGeometryOverrides,
  ThemePresetId,
  ThemeTokenOverrides,
} from '@kuma-mieru/theme';

export type {
  BorderStyle,
  CardViewMode,
  ColorMode,
  CompiledTheme,
  CustomCssCompileResult,
  CustomCssConfig,
  CustomCssDiagnostic,
  CustomCssSnippet,
  DensityMode,
  FontStyle,
  LetterSpacing,
  Md3ContrastLevel,
  Md3Options,
  Md3ResolvedResult,
  Md3SchemeVariant,
  PlaygroundTabId,
  RadiusPreset,
  ResolvedColorMode,
  SurfaceStyle,
  ThemeAccessMode,
  ThemeBootSnapshot,
  ThemeConfig,
  ThemeDeploymentConfig,
  ThemeGeometryOverrides,
  ThemePalette,
  ThemePresetCategory,
  ThemePresetDefinition,
  ThemePresetId,
  ThemeStyleProfile,
  ThemeTokenOverrides,
} from '@kuma-mieru/theme';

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
