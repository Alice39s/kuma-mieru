# @kuma-mieru/theme

Framework-agnostic theme compiler, Material Design 3 dynamic palette engine, PostCSS Custom CSS sanitizer, and GitHub Gist import/export utilities for Kuma Mieru.

## Requirements

- Node.js `>= 20.0.0` or Bun `>= 1.1`
- ESM (`"type": "module"`)
- Optional peer dependency: `@heroui/theme` (required only when importing `@kuma-mieru/theme/hero` or `@kuma-mieru/theme/palette`)

## Installation

```bash
npm install @kuma-mieru/theme
# or
bun add @kuma-mieru/theme
```

## Subpath exports

- `@kuma-mieru/theme`: theme presets, compiler, MD3 engine, Custom CSS sanitizer, Valibot schemas, share link helpers, and Gist import/export
- `@kuma-mieru/theme/hero`: HeroUI Tailwind plugin instance
- `@kuma-mieru/theme/palette`: static dark palette map for non-CSS renderers (such as OG image generation)
- `@kuma-mieru/theme/tokens.css`: shared CSS custom properties and typography utilities

## Usage

### Compile a theme and format CSS variables

```ts
import { compileTheme, createDefaultThemeConfig, formatCompiledThemeCss } from '@kuma-mieru/theme';

const config = createDefaultThemeConfig({
  defaultPreset: 'md3',
  md3Seed: '#006a6a',
  md3Variant: 'tonal-spot',
});

const dark = compileTheme(config, 'dark');
const css = formatCompiledThemeCss(config);
```

### Sanitize Custom CSS

`compileCustomCss` parses CSS through PostCSS, enforces size/rule/nesting caps (`32768` bytes, `500` rules, `10` levels), blocks `@import`, `@charset`, `@namespace`, `javascript:`, `vbscript:`, `data:text/html`, `expression()`, `-moz-binding`, and external resource URLs (including custom properties) when `blockExternalUrls: true`, wraps rules in a cascade layer, and excludes `[data-theme-playground]`.

```ts
import { compileCustomCss } from '@kuma-mieru/theme';

const result = compileCustomCss('.km-monitor-card { border-radius: 16px; }', {
  layer: 'km-user-css',
  protectPlayground: true,
  blockExternalUrls: true,
});
if (result.valid) {
  console.log(result.css);
}
```

### Import and export themes via GitHub Gist

Gist payloads only accept whitelisted `ThemeConfig` JSON fields or `.css` files and run every Custom CSS block through `compileCustomCss` before acceptance.

```ts
import { createThemeGist, fetchThemeFromGist } from '@kuma-mieru/theme';

const imported = await fetchThemeFromGist(
  'https://gist.github.com/user/0123456789abcdef0123456789abcdef'
);
if (imported.ok) {
  console.log(imported.config.preset);
}

const exported = await createThemeGist(config, {
  token: process.env.GITHUB_GIST_TOKEN!,
  isPublic: false,
});
```

## License

[MPL-2.0](./LICENSE). Source repository: [Alice39s/kuma-mieru](https://github.com/Alice39s/kuma-mieru).
