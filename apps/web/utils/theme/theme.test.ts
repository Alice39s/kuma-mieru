import { describe, expect, test } from 'bun:test';
import { parse } from 'valibot';

import { THEME_PRESETS } from '@/config/theme-presets';
import { themeConfigSchema } from '@/config/theme-schemas';
import {
  CUSTOM_CSS_MAX_BYTES,
  MD3_SCHEME_VARIANTS,
  THEME_PRESET_IDS,
  THEME_STYLE_IDS,
} from '@/constants/theme';
import { buildThemeBootScript } from './boot-script';
import {
  buildColorScaleVars,
  contrastRatio,
  ensureContrastHex,
  harmonizeHex,
  hexToHslChannels,
} from './color';
import { compileTheme, formatCompiledThemeCss } from './compiler';
import { compileCustomCss } from './custom-css';
import { createDefaultThemeConfig } from './defaults';
import { resolveMd3Theme } from './md3-engine';
import {
  buildShareUrl,
  decodeEnvCustomCss,
  decodeThemeSharePayload,
  encodeThemeSharePayload,
  exportEnvSnippet,
  exportThemeJson,
  parseThemeJson,
} from './share';

describe('theme color utilities', () => {
  test('converts hex to HeroUI space-separated HSL channels without hsl() wrapper', () => {
    const channels = hexToHslChannels('#006fee');
    expect(channels).toMatch(/^\d+(?:\.\d+)? \d+(?:\.\d+)?% \d+(?:\.\d+)?%$/);
    expect(channels).not.toContain('hsl(');
  });

  test('generates full 50..900 HeroUI scale vars', () => {
    const vars = buildColorScaleVars('primary', '#3b82f6', 'dark');
    expect(vars['--heroui-primary']).toBeDefined();
    expect(vars['--heroui-primary-foreground']).toBeDefined();
    for (const step of ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900']) {
      expect(vars[`--heroui-primary-${step}`]).toBeDefined();
    }
  });

  test('ensures WCAG AA contrast when foreground is too close to background', () => {
    const fixed = ensureContrastHex('#777777', '#666666', 4.5);
    expect(contrastRatio(fixed, '#666666')).toBeGreaterThanOrEqual(4.5);
  });

  test('harmonizes status color toward seed color while returning valid hex', () => {
    const harmonized = harmonizeHex('#17c964', '#6750a4');
    expect(harmonized).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('theme presets and compiler', () => {
  test('includes default, md3, classic, and curated dual-mode presets', () => {
    expect(THEME_PRESETS.map(p => p.id)).toEqual([...THEME_PRESET_IDS]);
    expect(THEME_PRESETS).toHaveLength(45);
  });

  test('every preset compiles cleanly in both light and dark modes with readable contrast', () => {
    for (const preset of THEME_PRESETS) {
      for (const mode of ['light', 'dark'] as const) {
        const config = createDefaultThemeConfig({ defaultPreset: preset.id });
        const compiled = compileTheme(config, mode);

        expect(compiled.variables['--heroui-background']).toBeDefined();
        expect(compiled.variables['--heroui-foreground']).toBeDefined();
        expect(compiled.variables['--heroui-divider']).toMatch(
          /^\d+(?:\.\d+)? \d+(?:\.\d+)?% \d+(?:\.\d+)?%$/
        );
        expect(compiled.variables['--km-status-up']).toBeDefined();
        expect(compiled.variables['--km-status-maintenance']).toBeDefined();
        expect(compiled.variables['--km-font-body']).toBeDefined();
        expect(compiled.variables['--km-letter-spacing']).toBeDefined();
        expect(compiled.variables['--km-shadow-color']).toMatch(
          /^\d+(?:\.\d+)? \d+(?:\.\d+)?% \d+(?:\.\d+)?%$/
        );
        expect(compiled.attributes['data-km-preset']).toBe(preset.id);
        expect(['sans', 'serif', 'mono']).toContain(compiled.attributes['data-km-font']);
        expect(['tight', 'normal', 'wide']).toContain(compiled.attributes['data-km-tracking']);

        const fgBgContrast = contrastRatio(
          compiled.resolvedPalette.foreground,
          compiled.resolvedPalette.background
        );
        const fgCardContrast = contrastRatio(
          compiled.resolvedPalette.foreground,
          compiled.resolvedPalette.surfaceCard
        );
        expect(fgBgContrast).toBeGreaterThanOrEqual(4.5);
        expect(fgCardContrast).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test('compiles brutal, clay, bold border, zero radius, serif/mono font, and tracking details', () => {
    const brutalLight = compileTheme(
      createDefaultThemeConfig({ defaultPreset: 'neo-brutalism' }),
      'light'
    );
    expect(brutalLight.attributes['data-km-radius']).toBe('none');
    expect(brutalLight.attributes['data-km-surface']).toBe('brutal');
    expect(brutalLight.attributes['data-km-border']).toBe('bold');
    expect(brutalLight.variables['--km-radius-card']).toBe('0px');
    expect(brutalLight.variables['--km-card-border-width']).toBe('2px');
    expect(brutalLight.variables['--km-card-shadow']).toContain('3px 3px 0px 0px');

    const clayLight = compileTheme(
      createDefaultThemeConfig({ defaultPreset: 'claymorphism' }),
      'light'
    );
    expect(clayLight.attributes['data-km-surface']).toBe('clay');
    expect(clayLight.variables['--km-card-shadow']).toContain('inset 0 1px 0 0');

    const serifPaper = compileTheme(
      createDefaultThemeConfig({ defaultPreset: 'vintage-paper' }),
      'light'
    );
    expect(serifPaper.attributes['data-km-font']).toBe('serif');
    expect(serifPaper.variables['--km-font-body']).toContain('serif');

    const customOverrides = compileTheme(
      parse(themeConfigSchema, {
        version: 1,
        preset: 'vercel',
        geometry: {
          radius: 'none',
          surfaceStyle: 'brutal',
          borderStyle: 'bold',
          fontStyle: 'mono',
          letterSpacing: 'wide',
        },
      }),
      'dark'
    );
    expect(customOverrides.attributes['data-km-font']).toBe('mono');
    expect(customOverrides.attributes['data-km-tracking']).toBe('wide');
    expect(customOverrides.variables['--km-letter-spacing']).toBe('0.025em');
  });

  test('MD3 engine generates standard --md-sys-color-* roles for every scheme variant', () => {
    for (const variant of MD3_SCHEME_VARIANTS) {
      const dark = resolveMd3Theme(
        { seedColor: '#6750a4', variant, contrast: 0, harmonizeStatus: true },
        'dark'
      );
      expect(dark.sysVars['--md-sys-color-surface']).toMatch(/^#[0-9a-f]{6}$/);
      expect(dark.sysVars['--md-sys-color-surface-container-low']).toMatch(/^#[0-9a-f]{6}$/);
      expect(dark.sysVars['--md-sys-color-outline-variant']).toMatch(/^#[0-9a-f]{6}$/);
      expect(
        contrastRatio(dark.palette.foreground, dark.palette.surfaceCard)
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('formats compiled CSS with both :root and .dark blocks', () => {
    const config = createDefaultThemeConfig({ defaultPreset: 'vesper' });
    const css = formatCompiledThemeCss(config, '.km-monitor-card { opacity: 0.95; }');
    expect(css).toContain(':root {');
    expect(css).toContain('.dark {');
    expect(css).toContain('--heroui-background:');
    expect(css).toContain('.km-monitor-card { opacity: 0.95; }');
  });
});

describe('custom CSS sanitizer and playground protection', () => {
  test('wraps valid CSS in requested cascade layer and protects playground selectors', () => {
    const result = compileCustomCss(
      `* { opacity: 0.5; }
.km-monitor-card::after { content: ""; }
@keyframes pulse { from { opacity: 0; } to { opacity: 1; } }`,
      { layer: 'km-user-css', protectPlayground: true }
    );

    expect(result.valid).toBe(true);
    expect(result.diagnostics).toHaveLength(0);
    expect(result.css).toContain('@layer km-user-css');
    expect(result.css).toContain('*:not([data-theme-playground]):not([data-theme-playground] *)');
    expect(result.css).toContain(
      '.km-monitor-card:not([data-theme-playground]):not([data-theme-playground] *)::after'
    );
    expect(result.css).toContain('from { opacity: 0; }');
  });

  test('blocks @import and dangerous URL schemes with diagnostics', () => {
    const importResult = compileCustomCss('@import url("https://evil.invalid/a.css");', {
      layer: 'km-user-css',
    });
    expect(importResult.valid).toBe(false);
    expect(importResult.diagnostics[0]?.message).toContain('@import');

    const jsUrlResult = compileCustomCss('body { background: url(javascript:alert(1)); }', {
      layer: 'km-user-css',
    });
    expect(jsUrlResult.valid).toBe(false);
    expect(jsUrlResult.diagnostics[0]?.message).toContain('javascript:');

    const demoRemoteUrl = compileCustomCss(
      '.km-monitor-card { background-image: url("https://attacker.invalid/pixel.png"); }',
      { layer: 'km-user-css', blockExternalUrls: true }
    );
    expect(demoRemoteUrl.valid).toBe(false);
    expect(demoRemoteUrl.diagnostics[0]?.message).toContain('Demo mode');

    const demoProtocolRelativeUrl = compileCustomCss(
      '.km-monitor-card { background-image: url(//attacker.invalid/pixel.png); }',
      { layer: 'km-user-css', blockExternalUrls: true }
    );
    expect(demoProtocolRelativeUrl.valid).toBe(false);
  });

  test('reports syntax error with line and column', () => {
    const result = compileCustomCss('.a { color: red;\n.b { color: blue; }', {
      layer: 'km-user-css',
    });
    expect(result.valid).toBe(false);
    expect(result.diagnostics.length).toBeGreaterThan(0);
    expect(result.diagnostics[0]?.line).toBeGreaterThanOrEqual(1);
  });

  test('rejects oversized Custom CSS payloads', () => {
    const huge = `.a { color: red; }\n`.repeat(Math.ceil(CUSTOM_CSS_MAX_BYTES / 10));
    const result = compileCustomCss(huge, { layer: 'km-user-css' });
    expect(result.valid).toBe(false);
  });
});

describe('share payload and JSON import/export', () => {
  test('round-trips ThemeConfig through URL share encoding', () => {
    const original = parse(themeConfigSchema, {
      version: 1,
      preset: 'md3',
      md3: {
        seedColor: '#0f766e',
        variant: 'expressive',
        contrast: 0.5,
        harmonizeStatus: true,
      },
      overrides: {
        primary: '#006a6a',
      },
      geometry: {
        density: 'compact',
        monoNumeric: true,
      },
      customCss: {
        enabled: true,
        code: '.km-monitor-card { border-style: dashed; }',
      },
    });

    const encoded = encodeThemeSharePayload(original);
    const decoded = decodeThemeSharePayload(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.config).toEqual(original);
    }

    const shareUrl = buildShareUrl('https://status.example.com/?safe=1', original);
    expect(shareUrl).not.toContain('safe=1');
    expect(shareUrl).toContain('t=');
  });

  test('exports and validates JSON and full .env snippets with lossless Custom CSS escaping', () => {
    const config = parse(themeConfigSchema, {
      version: 1,
      preset: 'md3',
      md3: {
        seedColor: '#6750a4',
        variant: 'fidelity',
        contrast: 0.5,
        harmonizeStatus: false,
      },
      overrides: {
        primary: '#2563eb',
      },
      geometry: {
        radius: 'none',
        surfaceStyle: 'brutal',
        borderStyle: 'bold',
        density: 'compact',
        fontStyle: 'mono',
        letterSpacing: 'tight',
      },
      customCss: {
        enabled: true,
        code: '.km-card[data-name="main"]::after {\n  content: "$ok";\n}',
      },
    });
    const json = exportThemeJson(config);
    const parsed = parseThemeJson(json);
    expect(parsed.ok).toBe(true);

    const invalid = parseThemeJson('{"preset": "not-a-preset"}');
    expect(invalid.ok).toBe(false);

    const envSnippet = exportEnvSnippet(config);
    expect(envSnippet).toContain('KUMA_MIERU_DEFAULT_THEME=md3');
    expect(envSnippet).toContain('KUMA_MIERU_MD3_SEED=#6750a4');
    expect(envSnippet).toContain('KUMA_MIERU_MD3_VARIANT=fidelity');
    expect(envSnippet).toContain('KUMA_MIERU_MD3_CONTRAST=0.5');
    expect(envSnippet).toContain('KUMA_MIERU_MD3_HARMONIZE_STATUS=false');
    expect(envSnippet).toContain(`KUMA_MIERU_THEME_OVERRIDES='{"primary":"#2563eb"}'`);
    expect(envSnippet).toContain(
      `KUMA_MIERU_THEME_GEOMETRY='{"radius":"none","surfaceStyle":"brutal","borderStyle":"bold","density":"compact","fontStyle":"mono","letterSpacing":"tight"}'`
    );

    const cssMatch = envSnippet.match(/KUMA_MIERU_CUSTOM_CSS="([\s\S]*)"$/);
    expect(cssMatch).not.toBeNull();
    expect(decodeEnvCustomCss(cssMatch?.[1] ?? '')).toBe(config.customCss.code);
  });

  test('boot script only applies deployment snapshot and never reads client theme overrides', () => {
    const script = buildThemeBootScript({
      defaultPreset: 'vesper',
      md3Seed: '#3b82f6',
      md3Variant: 'tonal-spot',
      customCss: '.km-monitor-card { opacity: 0.95; }',
      allowUpstreamCustomCss: false,
    });
    expect(script).toContain(THEME_STYLE_IDS.server);
    expect(script).not.toContain(THEME_STYLE_IDS.user);
    expect(script).not.toContain('km-theme-boot-v1');
    expect(script).not.toContain('km-theme-config-v1');
  });
});
