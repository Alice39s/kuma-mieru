import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'valibot';
import { DEFAULT_SITE_META as DEFAULT_SITE_META_VALUES } from '../config/defaults';
import { generatedConfigSchema, siteMetaSchema } from '../config/schemas';
import type { SiteMeta } from '../config/schemas';
import {
  DEFAULT_THEME_DEPLOYMENT_CONFIG,
  MD3_CONTRAST_LEVELS,
  MD3_SCHEME_VARIANTS,
  THEME_PRESET_IDS,
  themeDeploymentConfigSchema,
  themeGeometryOverridesSchema,
  themeTokenOverridesSchema,
} from '../types/theme';
import { resolvePreloadDataFromHtml } from '../utils/preload-data';
import { decodeEnvCustomCss } from '../utils/theme/share';
import { getString, getBooleanWithSource } from './lib/env';
import { resolveEndpointConfig } from './lib/uptime-kuma';

import 'dotenv/config';

const DEFAULT_SITE_META = parse(siteMetaSchema, DEFAULT_SITE_META_VALUES);

interface StringOverride {
  value: string | undefined;
  isDefined: boolean;
  source?: string;
}

const toOverride = (resolved: { value: string | undefined; source?: string }): StringOverride => ({
  value: resolved.value,
  isDefined: resolved.value !== undefined,
  source: resolved.source,
});

const formatOverrideForLog = ({ isDefined, value, source }: StringOverride): string => {
  if (!isDefined) return 'Not set';
  const label = source ? ` [${source}]` : '';
  if (value === '') return `(empty string)${label}`;
  return `${value ?? '(undefined)'}${label}`;
};

const buildIconCandidates = (
  sources: Array<string | undefined | null>,
  defaultIcon: string
): string[] => {
  const seen = new Set<string>();
  const candidates: string[] = [];

  for (const source of sources) {
    if (typeof source !== 'string') continue;
    const trimmed = source.trim();
    if (!trimmed) continue;
    if (seen.has(trimmed)) continue;
    candidates.push(trimmed);
    seen.add(trimmed);
  }

  if (!seen.has(defaultIcon)) {
    candidates.push(defaultIcon);
    seen.add(defaultIcon);
  }

  if (candidates.length === 0) {
    candidates.push(defaultIcon);
  }

  return candidates;
};

const resolveSiteMeta = ({
  overrides,
  remoteMeta,
}: {
  overrides: {
    title: StringOverride;
    description: StringOverride;
    icon: StringOverride;
  };
  remoteMeta?: Partial<Pick<SiteMeta, 'title' | 'description' | 'icon'>>;
}): SiteMeta => {
  const title = overrides.title.isDefined
    ? (overrides.title.value ?? '')
    : (remoteMeta?.title ?? DEFAULT_SITE_META.title);

  const description = overrides.description.isDefined
    ? (overrides.description.value ?? '')
    : (remoteMeta?.description ?? DEFAULT_SITE_META.description);

  const iconCandidates = buildIconCandidates(
    [overrides.icon.isDefined ? overrides.icon.value : undefined, remoteMeta?.icon],
    DEFAULT_SITE_META.icon
  );

  return parse(siteMetaSchema, {
    title,
    description,
    icon: iconCandidates[0],
    iconCandidates,
  });
};

async function fetchSiteMeta(baseUrl: string, pageId: string) {
  const titleOverride = toOverride(getString('KUMA_MIERU_TITLE'));
  const descriptionOverride = toOverride(getString('KUMA_MIERU_DESCRIPTION'));
  const iconOverride = toOverride(getString('KUMA_MIERU_ICON'));
  const overrides = {
    title: titleOverride,
    description: descriptionOverride,
    icon: iconOverride,
  };

  console.log('[env] [site_meta_overrides]');
  console.log(`[env] - TITLE: ${formatOverrideForLog(titleOverride)}`);
  console.log(`[env] - DESCRIPTION: ${formatOverrideForLog(descriptionOverride)}`);
  console.log(`[env] - ICON: ${formatOverrideForLog(iconOverride)}`);

  const hasAnyOverride =
    titleOverride.isDefined || descriptionOverride.isDefined || iconOverride.isDefined;

  try {
    const response = await fetch(`${baseUrl}/status/${pageId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch site meta: ${response.status} ${response.statusText}`);
    }

    const html = await response.text();
    const { data: preloadData } = await resolvePreloadDataFromHtml({
      html,
      baseUrl,
      pageId,
      logger: console,
      includeHtmlDiagnostics: true,
    });

    const remoteMeta: Partial<Pick<SiteMeta, 'title' | 'description' | 'icon'>> = {
      title: preloadData.config.title ?? undefined,
      description: preloadData.config.description ?? undefined,
      icon: preloadData.config.icon ?? undefined,
    };

    const resolvedMeta = resolveSiteMeta({
      overrides,
      remoteMeta,
    });

    if (resolvedMeta.iconCandidates.length > 1) {
      console.log(
        `[env] - ICON_CANDIDATES: ${resolvedMeta.iconCandidates
          .map((item, index) => {
            const label =
              index === 0 && iconOverride.isDefined
                ? `${item} (env)`
                : index === 0
                  ? `${item} (resolved)`
                  : item;
            return label;
          })
          .join(' -> ')}`
      );
    }

    return resolvedMeta;
  } catch (error) {
    console.error('Error fetching site meta:', error);

    if (hasAnyOverride) {
      return resolveSiteMeta({ overrides });
    }

    return parse(siteMetaSchema, DEFAULT_SITE_META);
  }
}

async function generateConfig() {
  try {
    console.log('[env] [generate-config] [start]');

    const endpoint = resolveEndpointConfig();
    const { baseUrl, pageIds, pageEndpoints } = endpoint;

    console.log(`[env] - source: ${endpoint.source}`);
    console.log(`[env] - baseUrl: ${baseUrl}`);
    console.log(`[env] - pageIds: ${pageIds.join(', ')}`);
    console.log(
      `[env] - pageEndpoints: ${pageEndpoints.map(p => `${p.id}@${p.baseUrl}`).join(', ')}`
    );

    const defaultPageId = pageIds[0];

    try {
      new URL(baseUrl);
    } catch {
      throw new Error('Resolved Uptime Kuma base URL must be a valid URL');
    }

    const isEditThisPage = getBooleanWithSource('KUMA_MIERU_EDIT_THIS_PAGE', false);
    const isShowStarButton = getBooleanWithSource('KUMA_MIERU_SHOW_STAR_BUTTON', true);

    const rawDefaultTheme = process.env.KUMA_MIERU_DEFAULT_THEME?.trim().toLowerCase();
    const rawMd3Seed = process.env.KUMA_MIERU_MD3_SEED?.trim();
    const rawMd3Variant = process.env.KUMA_MIERU_MD3_VARIANT?.trim().toLowerCase();
    const rawMd3Contrast = process.env.KUMA_MIERU_MD3_CONTRAST?.trim();
    const rawMd3Harmonize = process.env.KUMA_MIERU_MD3_HARMONIZE_STATUS?.trim().toLowerCase();
    const rawThemeOverrides = process.env.KUMA_MIERU_THEME_OVERRIDES?.trim();
    const rawThemeGeometry = process.env.KUMA_MIERU_THEME_GEOMETRY?.trim();
    const rawCustomCss = decodeEnvCustomCss(process.env.KUMA_MIERU_CUSTOM_CSS ?? '');
    const allowUpstreamCustomCss =
      process.env.KUMA_MIERU_ALLOW_UPSTREAM_CUSTOM_CSS?.trim().toLowerCase() === 'true';

    if (
      rawDefaultTheme &&
      !THEME_PRESET_IDS.includes(rawDefaultTheme as (typeof THEME_PRESET_IDS)[number])
    ) {
      throw new Error(
        `Invalid KUMA_MIERU_DEFAULT_THEME "${rawDefaultTheme}". Supported values: ${THEME_PRESET_IDS.join(', ')}`
      );
    }

    if (
      rawMd3Variant &&
      !MD3_SCHEME_VARIANTS.includes(rawMd3Variant as (typeof MD3_SCHEME_VARIANTS)[number])
    ) {
      throw new Error(
        `Invalid KUMA_MIERU_MD3_VARIANT "${rawMd3Variant}". Supported values: ${MD3_SCHEME_VARIANTS.join(', ')}`
      );
    }

    let parsedMd3Contrast: (typeof MD3_CONTRAST_LEVELS)[number] | undefined;
    if (rawMd3Contrast) {
      const numericContrast = Number(rawMd3Contrast);
      if (!MD3_CONTRAST_LEVELS.includes(numericContrast as (typeof MD3_CONTRAST_LEVELS)[number])) {
        throw new Error(
          `Invalid KUMA_MIERU_MD3_CONTRAST "${rawMd3Contrast}". Supported values: ${MD3_CONTRAST_LEVELS.join(', ')}`
        );
      }
      parsedMd3Contrast = numericContrast as (typeof MD3_CONTRAST_LEVELS)[number];
    }

    let parsedMd3Harmonize: boolean | undefined;
    if (rawMd3Harmonize) {
      if (rawMd3Harmonize !== 'true' && rawMd3Harmonize !== 'false') {
        throw new Error(
          `Invalid KUMA_MIERU_MD3_HARMONIZE_STATUS "${rawMd3Harmonize}". Supported values: true, false`
        );
      }
      parsedMd3Harmonize = rawMd3Harmonize === 'true';
    }

    let parsedOverrides: ReturnType<typeof parse<typeof themeTokenOverridesSchema>> | undefined;
    if (rawThemeOverrides) {
      let overridesJson: unknown;
      try {
        overridesJson = JSON.parse(rawThemeOverrides);
      } catch (error) {
        throw new Error(
          `Invalid JSON in KUMA_MIERU_THEME_OVERRIDES: ${error instanceof Error ? error.message : String(error)}`
        );
      }
      parsedOverrides = parse(themeTokenOverridesSchema, overridesJson);
    }

    let parsedGeometry: ReturnType<typeof parse<typeof themeGeometryOverridesSchema>> | undefined;
    if (rawThemeGeometry) {
      let geometryJson: unknown;
      try {
        geometryJson = JSON.parse(rawThemeGeometry);
      } catch (error) {
        throw new Error(
          `Invalid JSON in KUMA_MIERU_THEME_GEOMETRY: ${error instanceof Error ? error.message : String(error)}`
        );
      }
      parsedGeometry = parse(themeGeometryOverridesSchema, geometryJson);
    }

    const themeDeployment = parse(themeDeploymentConfigSchema, {
      defaultPreset: rawDefaultTheme || DEFAULT_THEME_DEPLOYMENT_CONFIG.defaultPreset,
      md3Seed: rawMd3Seed || DEFAULT_THEME_DEPLOYMENT_CONFIG.md3Seed,
      md3Variant: rawMd3Variant || DEFAULT_THEME_DEPLOYMENT_CONFIG.md3Variant,
      ...(parsedMd3Contrast !== undefined ? { md3Contrast: parsedMd3Contrast } : {}),
      ...(parsedMd3Harmonize !== undefined ? { md3HarmonizeStatus: parsedMd3Harmonize } : {}),
      ...(parsedOverrides ? { overrides: parsedOverrides } : {}),
      ...(parsedGeometry ? { geometry: parsedGeometry } : {}),
      customCss: rawCustomCss,
      allowUpstreamCustomCss,
    });

    console.log(
      `[env] - isEditThisPage: ${isEditThisPage.value}` +
        (isEditThisPage.source ? ` [${isEditThisPage.source}]` : '')
    );
    console.log(
      `[env] - isShowStarButton: ${isShowStarButton.value}` +
        (isShowStarButton.source ? ` [${isShowStarButton.source}]` : '')
    );
    console.log(
      `[env] - theme: preset=${themeDeployment.defaultPreset}, md3Seed=${themeDeployment.md3Seed}, md3Variant=${themeDeployment.md3Variant}, customCssLength=${themeDeployment.customCss.length}, allowUpstreamCustomCss=${themeDeployment.allowUpstreamCustomCss}`
    );

    const pageConfigEntries = [] as Array<{
      id: string;
      baseUrl: string;
      siteMeta: SiteMeta;
    }>;

    for (const page of pageEndpoints) {
      try {
        const siteMeta = await fetchSiteMeta(page.baseUrl, page.id);
        pageConfigEntries.push({
          id: page.id,
          baseUrl: page.baseUrl,
          siteMeta,
        });
      } catch (error) {
        console.error(`Failed to fetch site meta for page "${page.id}":`, error);
        pageConfigEntries.push({
          id: page.id,
          baseUrl: page.baseUrl,
          siteMeta: parse(siteMetaSchema, DEFAULT_SITE_META),
        });
      }
    }

    const defaultSiteMeta = pageConfigEntries.find(entry => entry.id === defaultPageId)?.siteMeta;

    if (!defaultSiteMeta) {
      throw new Error(`Unable to resolve site metadata for default page "${defaultPageId}"`);
    }

    const config = parse(generatedConfigSchema, {
      baseUrl,
      pageId: defaultPageId,
      pageIds,
      pages: pageConfigEntries,
      siteMeta: defaultSiteMeta,
      isPlaceholder: false,
      isEditThisPage: isEditThisPage.value,
      isShowStarButton: isShowStarButton.value,
      theme: themeDeployment,
    });

    const configPath = path.join(process.cwd(), 'config', 'generated-config.json');

    const configDir = path.dirname(configPath);
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');

    console.log('✅ Configuration file generated successfully!');
    console.log(`[env] [generated-config.json] ${configPath}`);
  } catch (error) {
    if (error instanceof Error) {
      console.error('❌ Error generating configuration file:', error.message);
    } else {
      console.error('❌ Unknown error generating configuration file');
    }
    process.exit(1);
  }
}

generateConfig().catch(console.error);
