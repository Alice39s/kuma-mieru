import { parse } from 'valibot';

import { THEME_PRESET_MAP } from '@/config/theme-presets';
import { themeConfigSchema } from '@/config/theme-schemas';
import { DEFAULT_MD3_OPTIONS } from '@/constants/theme';
import type {
  ThemeConfig,
  ThemeDeploymentConfig,
  ThemePresetDefinition,
  ThemePresetId,
} from '@/types/theme';

export function getThemePreset(id: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESET_MAP[id];
}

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
