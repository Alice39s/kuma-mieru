import { describe, expect, test } from 'bun:test';
import {
  buildThemeGistPayload,
  compileCustomCss,
  compileTheme,
  createDefaultThemeConfig,
  createThemeGist,
  fetchThemeFromGist,
  GIST_THEME_CSS_FILENAME,
  GIST_THEME_JSON_FILENAME,
  parseGistId,
  parseGistThemeFiles,
  validateSafeThemeConfig,
} from '../src/index';

describe('@kuma-mieru/theme core compilation', () => {
  test('compiles presets and MD3 themes cleanly', () => {
    const config = createDefaultThemeConfig({
      defaultPreset: 'md3',
      md3Seed: '#006a6a',
      md3Variant: 'tonal-spot',
    });
    const compiled = compileTheme(config, 'dark');
    expect(compiled.preset).toBe('md3');
    expect(compiled.attributes['data-km-preset']).toBe('md3');
    expect(compiled.variables['--md-sys-color-primary']).toBeDefined();
  });

  test('sanitizes valid CSS and blocks XSS vectors', () => {
    const ok = compileCustomCss('.km-monitor-card { border-radius: 16px; }', {
      layer: 'km-user-css',
      protectPlayground: true,
      blockExternalUrls: true,
    });
    expect(ok.valid).toBe(true);
    expect(ok.css).toContain('@layer km-user-css');
    expect(ok.css).toContain(':not([data-theme-playground])');

    const bad = compileCustomCss(
      '@import url("https://evil.example/a.css"); .x { background: url(javascript:alert(1)); }',
      { layer: 'km-user-css', protectPlayground: true, blockExternalUrls: true }
    );
    expect(bad.valid).toBe(false);
    expect(bad.diagnostics.some(d => d.severity === 'error')).toBe(true);
  });
});

describe('Gist theme import/export and XSS guards', () => {
  test('parses valid Gist IDs and gist.github.com URLs only', () => {
    expect(parseGistId('0123456789abcdef0123456789abcdef')).toBe(
      '0123456789abcdef0123456789abcdef'
    );
    expect(parseGistId('https://gist.github.com/Alice39s/0123456789abcdef0123456789abcdef')).toBe(
      '0123456789abcdef0123456789abcdef'
    );
    expect(parseGistId('https://evil.example/0123456789abcdef0123456789abcdef')).toBeNull();
    expect(parseGistId('javascript:alert(1)')).toBeNull();
    expect(parseGistId('not-a-gist')).toBeNull();
  });

  test('strips unknown non-whitelisted fields and accepts safe config from Gist', () => {
    const payload = {
      version: 1,
      preset: 'catppuccin',
      overrides: { primary: '#3b82f6' },
      customCss: {
        enabled: true,
        code: '.km-monitor-card { border-radius: 14px; }',
      },
      injectedHtml: '<script>alert(1)</script>',
      __proto__: { polluted: true },
    };

    const result = parseGistThemeFiles({
      [GIST_THEME_JSON_FILENAME]: {
        filename: GIST_THEME_JSON_FILENAME,
        content: JSON.stringify(payload),
      },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.preset).toBe('catppuccin');
      expect('injectedHtml' in result.config).toBe(false);
      expect(result.config.customCss.code).toContain('.km-monitor-card');
    }
  });

  test('rejects Gist payloads containing malicious CSS directives or external URLs', () => {
    const maliciousJson = parseGistThemeFiles({
      [GIST_THEME_JSON_FILENAME]: {
        content: JSON.stringify({
          version: 1,
          preset: 'default',
          customCss: {
            enabled: true,
            code: '.km-monitor-card { background: url("https://attacker.example/leak.png"); }',
          },
        }),
      },
    });
    expect(maliciousJson.ok).toBe(false);

    const maliciousCssOnly = parseGistThemeFiles({
      [GIST_THEME_CSS_FILENAME]: {
        content: '.km-monitor-card { background: url(data:text/html,<script>alert(1)</script>); }',
      },
    });
    expect(maliciousCssOnly.ok).toBe(false);
  });

  test('fetches and exports theme Gists via injected fetchFn', async () => {
    const base = createDefaultThemeConfig({ defaultPreset: 'tokyo-night' });
    const built = buildThemeGistPayload(base, { isPublic: false });
    expect(built.ok).toBe(true);

    const imported = await fetchThemeFromGist('0123456789abcdef0123456789abcdef', {
      fetchFn: () =>
        Promise.resolve({
          ok: true,
          status: 200,
          statusText: 'OK',
          json: () =>
            Promise.resolve({
              id: '0123456789abcdef0123456789abcdef',
              html_url: 'https://gist.github.com/Alice39s/0123456789abcdef0123456789abcdef',
              files: {
                [GIST_THEME_JSON_FILENAME]: {
                  filename: GIST_THEME_JSON_FILENAME,
                  content: JSON.stringify(base),
                },
              },
            }),
        }),
    });

    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.config.preset).toBe('tokyo-night');
      expect(imported.gistId).toBe('0123456789abcdef0123456789abcdef');
    }

    let postedAuth = '';
    const exported = await createThemeGist(base, {
      token: 'ghp_example_token',
      isPublic: true,
      fetchFn: (_url, init) => {
        const headers = init?.headers as Record<string, string>;
        postedAuth = headers.Authorization ?? '';
        return Promise.resolve({
          ok: true,
          status: 201,
          statusText: 'Created',
          json: () =>
            Promise.resolve({
              id: 'abcdef0123456789abcdef0123456789',
              html_url: 'https://gist.github.com/Alice39s/abcdef0123456789abcdef0123456789',
            }),
        });
      },
    });

    expect(postedAuth).toBe('Bearer ghp_example_token');
    expect(exported.ok).toBe(true);
    if (exported.ok) {
      expect(exported.gistId).toBe('abcdef0123456789abcdef0123456789');
    }
  });

  test('validateSafeThemeConfig rejects invalid color overrides', () => {
    const res = validateSafeThemeConfig({
      version: 1,
      preset: 'default',
      overrides: { primary: 'red; } body { display:none }' },
    });
    expect(res.ok).toBe(false);
  });
});
