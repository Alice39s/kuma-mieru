import { describe, expect, test } from 'bun:test';
import dotenv from 'dotenv';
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
  test('includes default, md3, classic, curated, and Windows era dual-mode presets', () => {
    expect(THEME_PRESETS.map(p => p.id)).toEqual([...THEME_PRESET_IDS]);
    expect(THEME_PRESETS).toHaveLength(50);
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

    for (const winId of ['win95', 'win2k', 'winxp', 'win10', 'win11'] as const) {
      const compiledWin = compileTheme(createDefaultThemeConfig({ defaultPreset: winId }), 'light');
      expect(compiledWin.attributes['data-km-preset']).toBe(winId);
      expect(compiledWin.variables['--heroui-primary']).toBeDefined();
    }

    // Classic & UWP Windows eras stay sharp at the token level (XP uses top-only window corners via preset CSS)
    for (const sharpWinId of ['win95', 'win2k', 'winxp', 'win10'] as const) {
      const compiled = compileTheme(
        createDefaultThemeConfig({ defaultPreset: sharpWinId }),
        'light'
      );
      expect(compiled.attributes['data-km-radius']).toBe('none');
      expect(compiled.variables['--km-radius-card']).toBe('0px');
    }
    const win11 = compileTheme(createDefaultThemeConfig({ defaultPreset: 'win11' }), 'light');
    expect(win11.attributes['data-km-radius']).toBe('subtle');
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

  test('MD3 overrides propagate to --md-sys-color-* tokens', () => {
    const config = parse(themeConfigSchema, {
      version: 1,
      preset: 'md3',
      overrides: {
        background: '#101216',
        surfaceCard: '#1b1f27',
        divider: '#334155',
        primary: '#22c55e',
      },
    });
    const compiled = compileTheme(config, 'dark');
    expect(compiled.variables['--md-sys-color-surface']).toBe('#101216');
    expect(compiled.variables['--md-sys-color-surface-container-low']).toBe('#1b1f27');
    expect(compiled.variables['--md-sys-color-outline-variant']).toBe('#334155');
    expect(compiled.variables['--md-sys-color-primary']).toBe('#22c55e');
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
    expect(demoRemoteUrl.diagnostics[0]?.message).toContain('External URLs');

    const demoProtocolRelativeUrl = compileCustomCss(
      '.km-monitor-card { background-image: url(//attacker.invalid/pixel.png); }',
      { layer: 'km-user-css', blockExternalUrls: true }
    );
    expect(demoProtocolRelativeUrl.valid).toBe(false);

    // Obfuscation and alternative resource-loading CSS functions must also be blocked.
    for (const bypassPayload of [
      'div { background: \\75 rl("https://evil.invalid/a"); }',
      'div { background: url("\\68 ttps://evil.invalid/a"); }',
      'div { background: url("ht\\\ntps://evil.invalid/a"); }',
      'div { background: url(/*comment*/"https://evil.invalid/a"); }',
      'div { background: image-set("https://evil.invalid/a.png" 1x); }',
      'div { background: image-set(url(data:image/gif;base64,R0lGODlhAQABAAAAACw=) 1x, "https://evil.invalid/a.png" 2x); }',
      'div { background: cross-fade(url(a.png), "https://evil.invalid/a.png"); }',
      'div { background: -webkit-image-set("https://evil.invalid/a.png" 1x); }',
      'div { background: url("ht\\09 tps:/\\09 /evil.invalid/track.png"); }',
      'div { background: url("java\\09 script:alert(1)"); }',
      '@imp\\6f rt "https://evil.invalid/a.css";',
      'div { b\\65 havior: url(foo); }',
      'div { background: url("java/*x*/script:alert(1)"); }',
    ]) {
      const bypassResult = compileCustomCss(bypassPayload, {
        layer: 'km-user-css',
        blockExternalUrls: true,
      });
      expect(bypassResult.valid).toBe(false);
    }

    // Direct targeting of [data-theme-playground] is rejected; descendant, comment, attribute, and global pseudo-element selectors are scoped.
    const directPlaygroundAttack = compileCustomCss('[data-theme-playground] { display: none; }', {
      layer: 'km-user-css',
      protectPlayground: true,
    });
    expect(directPlaygroundAttack.valid).toBe(false);

    const commentPseudoBypass = compileCustomCss(
      '* /* :: */ { opacity: 0.2; } :not([title="::"]) * { opacity: 0.3; } ::selection { background: red; }',
      { layer: 'km-user-css', protectPlayground: true }
    );
    expect(commentPseudoBypass.valid).toBe(true);
    expect(commentPseudoBypass.css).toContain(
      '*:not([data-theme-playground]):not([data-theme-playground] *)'
    );
    expect(commentPseudoBypass.css).toContain(
      ':not([title="::"]) *:not([data-theme-playground]):not([data-theme-playground] *)'
    );
    expect(commentPseudoBypass.css).toContain(
      ':not([data-theme-playground]):not([data-theme-playground] *)::selection'
    );

    const bodyDescendant = compileCustomCss('body * { opacity: 0.2; }', {
      layer: 'km-user-css',
      protectPlayground: true,
    });
    expect(bodyDescendant.valid).toBe(true);
    expect(bodyDescendant.css).toContain(
      'body *:not([data-theme-playground]):not([data-theme-playground] *)'
    );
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
        cardView: 'lite',
      },
      customCss: {
        enabled: true,
        code: '.km-card[data-name="main"]::after {\n  content: "$ok `cmd` \\n";\n}',
      },
    });
    const json = exportThemeJson(config);
    const parsed = parseThemeJson(json);
    expect(parsed.ok).toBe(true);

    const invalid = parseThemeJson('{"preset": "not-a-preset"}');
    expect(invalid.ok).toBe(false);

    const oversizedShare = decodeThemeSharePayload('a'.repeat(70_000));
    expect(oversizedShare.ok).toBe(false);

    const envSnippet = exportEnvSnippet(config);
    const parsedEnv = dotenv.parse(envSnippet);
    expect(parsedEnv.KUMA_MIERU_DEFAULT_THEME).toBe('md3');
    expect(parsedEnv.KUMA_MIERU_MD3_SEED).toBe('#6750a4');
    expect(parsedEnv.KUMA_MIERU_MD3_VARIANT).toBe('fidelity');
    expect(parsedEnv.KUMA_MIERU_MD3_CONTRAST).toBe('0.5');
    expect(parsedEnv.KUMA_MIERU_MD3_HARMONIZE_STATUS).toBe('false');
    expect(parsedEnv.KUMA_MIERU_THEME_OVERRIDES).toBe('{"primary":"#2563eb"}');
    expect(parsedEnv.KUMA_MIERU_THEME_GEOMETRY).toBe(
      '{"radius":"none","surfaceStyle":"brutal","borderStyle":"bold","density":"compact","fontStyle":"mono","letterSpacing":"tight","cardView":"lite"}'
    );
    expect(decodeEnvCustomCss(parsedEnv.KUMA_MIERU_CUSTOM_CSS ?? '')).toBe(config.customCss.code);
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
