---
name: kuma-mieru-design
description: Visual presentation rules, semantic theme tokens, preset surfaces, and component styling primitives for status monitoring dashboards, detail panels, alert banners, and theme inspection drawers across light and dark modes.
version: 2026-12-08
---

# Kuma Mieru Design System

## 1. Scope and Priority

- `[MUST]` This specification governs the visual presentation of monitoring dashboard layouts, metric detail views, status banners, collapsible notices, error displays, and the theme inspection drawer across light and dark modes.
- `[MUST]` This specification does not govern documentation portals, marketing landing pages, or upstream administrative consoles.
- `[MUST]` When visual rules conflict, resolve in strict order: factual accuracy and user readability, accessibility and contrast, primary monitoring scan tasks, project semantic token conventions, active theme preset expression, decorative styling.

## 2. Brand and Readers

- `[SHOULD]` The interface communicates operational clarity by placing overall health first, keeping card chrome restrained, and using semantic color strictly for status meaning rather than decoration.
- `[SHOULD]` Readers scan dense operational telemetry across desktop widescreen displays and mobile viewports in both daylight and dimly lit environments; text hierarchy and tabular figures must remain legible at a glance without hovering.
- `[SHOULD]` Copy uses concise, factual phrasing without marketing adjectives or decorative punctuation.

## 3. Page Structure and Composition

### Dashboard Overview Layout

- `[MUST]` First viewport shows top navigation chrome, overall status summary banner (carrying the single page `h1`), and the top row of grouped status cards.
- `[SHOULD]` Primary content arranges grouped cards in a responsive grid (1 column below `768px`, 2 columns from `768px`, 3 columns from `1280px`) with `16px` gaps inside a `1280px` centered container (`24px` horizontal padding).
- `[SHOULD]` Secondary notices (collapsible alerts and scheduled notices) sit above the card grid; attribution sits at the end position below main content.

### Single-Item Detail Layout

- `[MUST]` First viewport shows a return control, refresh bar, and a single expanded metric card centered at up to two-thirds width on desktop (`100%` on mobile).
- `[SHOULD]` Detailed time-series plots and full history strips occupy the main body of the expanded card.

### Floating Inspector Drawer

- `[MUST]` On desktop (`>= 640px`), the theme inspector renders as a docked floating panel on the trailing edge (`420px` wide) without a blocking page scrim so live dashboard cards remain directly visible.
- `[MUST]` On mobile (`< 640px`), the theme inspector renders as a bottom sheet occupying at most `76vh`, leaving the top status area visible for live comparison.

## 4. Visual Rules

### Typography and Numbers

- `[MUST]` Base root font size remains `100%` so browser text scaling works natively.
- `[MUST]` All numeric metrics (uptime percentages, latencies, counts, timestamps, WCAG ratios) use `font-variant-numeric: tabular-nums` via `.km-numeric`.
- `[SHOULD]` UI prose binds to `--km-font-body` (`sans` via `var(--font-sans)`, editorial `serif` system stack, or `mono` via `var(--font-mono)`) and `--km-letter-spacing` (`tight`, `normal`, `wide`); code blocks and numeric readouts in monospace-numeric themes use `var(--font-mono)` (`JetBrains Mono` with slashed zero `font-feature-settings: "zero" 1`).
- `[SHOULD]` Under the Material Design 3 preset (`[data-km-preset="md3"]`), headings use restrained medium weight (`500`) and tight tracking (`-0.01em`).

### Color Semantics and Contrast

- `[MUST]` Every surface, text, border, chart series, and alert tone binds to semantic CSS variables (`--km-*`, `--heroui-*`, and `--md-sys-color-*` under MD3) rather than hardcoded palette classes or hex literals.
- `[MUST]` Primary text on page background and card surfaces meets WCAG AA (`>= 4.5:1`); status indicators remain distinguishable in both light and dark modes.
- `[MUST]` Top status banners use tinted translucent semantic fills (`hsl(var(--km-status-*) / 0.14)`) with `text-foreground` text so light pastel status colors never lose legibility.
- `[SHOULD]` Dark-first presets (`monokai`, `vesper`, `cyberpunk`, `doom-64`, `perpetuity`, `darkmatter`) still provide an adapted light palette with readable darkened accents when light mode is active. (Decision: ensures switching color mode never produces unreadable contrast.)

### Surfaces, Borders, Radii, and Elevation

- `[MUST]` Under `[data-km-preset="md3"]`, resting cards use `box-shadow: none`, tonal surface container stepping (`--md-sys-color-surface-container-low` over `--md-sys-color-surface`), and a `1px` `--md-sys-color-outline-variant` border; shadows are reserved for floating popovers, menus, and drawers.
- `[SHOULD]` Card border width (`none`/`subtle`/`crisp`/`bold`), corner radii (`none`/`sharp`/`subtle`/`rounded`/`pill`), surface elevation (`flat`/`soft`/`elevated`/`clay`/`brutal`), body padding, font family, and letter spacing respond to the seven preset geometry attributes (`data-km-surface`, `data-km-border`, `data-km-density`, `data-km-radius`, `data-km-numeric`, `data-km-font`, `data-km-tracking`).
- `[SHOULD]` Tactile brutalist presets (`neo-brutalism`, `soft-pop`, `bubblegum`, `doom-64`, `mocha-mousse`, `kodama-grove`) pair solid offset shadows (`--km-shadow-color`) with crisp or `2px` bold borders; claymorphic presets (`claymorphism`, `pastel-dreams`) pair soft dual-layer shadows with subtle top highlight edges; Windows era presets (`win95`, `win2k`, `winxp`, `win10`, `win11`) apply period-appropriate 3D raised bevels, Luna accent rims, Metro reveal borders, and Mica highlight layers; `dracula`, `tokyo-night`, `cyberpunk`, and `perpetuity` add subtle accent border highlights on dark hover.

### Charts and Data Display

- `[MUST]` Each SVG `<linearGradient>` inside chart instances uses a React `useId()`-scoped ID to prevent cross-card gradient collisions.
- `[MUST]` Radial chart tracks bind to `hsl(var(--heroui-default-200))` and status rings bind to `hsl(var(--km-status-*))`.
- `[SHOULD]` Tooltip cards render on `bg-content3` with `border-divider` and `shadow-medium`.

### Interaction States, Accessibility, and Motion

- `[MUST]` Every focusable control shows a visible `2px` outline in `hsl(var(--heroui-focus))` with `2px` offset on `:focus-visible`.
- `[MUST]` Under `[data-km-preset="md3"]`, buttons apply a `currentColor` state layer (`::before`, `0.08` opacity on `@media (hover: hover)`, `0.10` on `:focus-visible` and `:active`).
- `[MUST]` Under `@media (prefers-reduced-motion: reduce)`, animations and transitions collapse to `0.01ms`.
- `[MUST]` Under `@media (forced-colors: active)`, cards, panels, and banners receive an explicit `1px solid CanvasText` border and focus outlines fall back to `Highlight`.
- `[MUST]` The theme inspector drawer and safety banners live inside `[data-theme-playground]` and reset their own semantic tokens in `@layer km-playground-ui` so broken user CSS or low-contrast overrides cannot lock controls out of reach.

## 5. Available Primitives

| Role                   | Implementation name or value                                                                                                                                            | Source or path                                                                                  | Usage condition                                                   | Status      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------- |
| Cascade Layer Order    | `@layer theme, base, components, utilities, km-preset, km-server-css, km-user-css, km-playground-ui`                                                                    | `styles/globals.css`                                                                            | Global CSS precedence control                                     | Implemented |
| Page & Card Surfaces   | `--km-surface-page`, `--km-surface-card`, `--km-surface-elevated`, `--km-surface-popover`, `--km-border-subtle`                                                         | `styles/globals.css`, `utils/theme/compiler.ts`                                                 | All container surfaces and dividers                               | Implemented |
| Semantic Status Colors | `--km-status-up`, `--km-status-down`, `--km-status-pending`, `--km-status-maintenance`, `--km-status-unknown`                                                           | `styles/globals.css`, `utils/monitor-status.ts`                                                 | Status indicators, rings, banners, charts                         | Implemented |
| HeroUI HSL Bridge      | `--heroui-background`, `--heroui-foreground`, `--heroui-content1..4`, `--heroui-divider`, `--heroui-primary`, `--heroui-success`, `--heroui-warning`, `--heroui-danger` | `utils/theme/compiler.ts`                                                                       | Space-separated HSL channels (`h s% l%`) for HeroUI v2 components | Implemented |
| MD3 System Roles       | `--md-sys-color-surface*`, `--md-sys-color-primary*`, `--md-sys-color-secondary*`, `--md-sys-color-outline*`                                                            | `utils/theme/md3-engine.ts`                                                                     | Active when `data-km-preset="md3"`                                | Implemented |
| Card Primitive         | `.km-monitor-card`, `.km-card-body`                                                                                                                                     | `styles/globals.css`, `components/MonitorCard.tsx`                                              | Full and lite monitor cards                                       | Implemented |
| Panel & Banner Hooks   | `.km-surface-panel`, `.km-status-banner`, `.km-status-block`, `.km-group-section`, `.km-control-pill`                                                                   | `styles/globals.css`                                                                            | Alerts, toolbars, heartbeat bars, groups                          | Implemented |
| Tabular Figures        | `.km-numeric`                                                                                                                                                           | `styles/globals.css`                                                                            | Percentages, latencies, timestamps, counts                        | Implemented |
| Playground Isolation   | `[data-theme-playground]`                                                                                                                                               | `styles/globals.css`, `components/theme/ThemePlaygroundDrawer.tsx`                              | Inspector drawer, safe mode and share preview banners             | Implemented |
| Theme Presets Registry | `THEME_PRESETS` (50 dual-mode presets across system, classic, minimal, editorial, nature, expressive, retro, and windows categories)                                    | `config/theme-presets.ts`, `config/theme-presets-curated.ts`, `config/theme-presets-windows.ts` | Theme switching, search, category filter, and preset cards        | Implemented |

### Extension Boundary

- **Public primitives**: Pages and Custom CSS may target only the tokens and `.km-*` hooks listed in the table above plus HeroUI `--heroui-*` variables.
- **Custom extension namespace**: User Custom CSS is compiled into `@layer km-user-css`; server/upstream CSS is compiled into `@layer km-server-css`. Page-specific classes must use the `.km-*` prefix.
- **Override conditions**: Custom CSS may override surface, typography, spacing, and border styles of `.km-*` primitives, except inside `[data-theme-playground]`, which is automatically excluded by PostCSS selector rewriting.

## 6. Copy and Number Formats

- `[MUST]` Uptime ratios display with two decimal places followed by `%` (e.g., `99.98%`).
- `[MUST]` Latency values include explicit units (`ms` or `s`) and remain aligned with `.km-numeric`.
- `[SHOULD]` Contrast diagnostics display WCAG ratios to one decimal place (e.g., `AA 5.2`).
- `[SHOULD]` Buttons use direct imperative labels (`Reset`, `Apply Locally`, `Copy Share Link`) without trailing exclamation marks.

## 7. Anti-Patterns

- `[MUST]` Hardcoded Tailwind color palettes (`bg-gray-*`, `text-blue-*`, `from-green-*`) or hex literals in dashboard components.
- `[MUST]` Static shared SVG `<linearGradient id="...">` across multiple chart instances on the same page.
- `[MUST]` Unscoped user CSS that can hide or recolor `[data-theme-playground]` controls.
- `[SHOULD]` Centered marketing hero blocks on operational status pages.
- `[SHOULD]` Nested bordered cards inside cards unless separating a distinct embedded document block.
- `[SHOULD]` Decorative colored icon tiles on ordinary metadata rows.
- `[SHOULD]` Small low-contrast text for primary health status or uptime readouts.
- `[SHOULD]` Pill badges for ordinary non-interactive metadata.

## 8. Implementation and Integration

- **Style entry point**: `styles/globals.css` declares cascade layers, semantic defaults, MD3 visual grammar, preset refinements, and `[data-theme-playground]` isolation.
- **Fonts**: `config/fonts.ts` loads `Noto_Sans_SC` (`--font-sans`) and `JetBrains_Mono` (`--font-mono`) attached on `<body>` in `app/layout.tsx`.
- **Theme switching and boot**: `utils/theme/boot-script.ts` injects a synchronous pre-paint script in `app/layout.tsx` that applies only the server deployment theme snapshot and the visitor's `light`/`dark`/`system` color-mode preference; `components/context/ThemeSystemContext.tsx` locks public visitors to the deployment theme and unlocks live editing, `?t=` share preview, and `?safe=1` safe mode only for authenticated admin sessions.
- **Admin and demo theme inspector controls**: When `KUMA_MIERU_ADMIN_TOKEN` is configured, `components/basic/navbar.tsx` exposes a subtle lock button that opens `components/theme/AdminUnlockModal.tsx` backed by `server/admin-auth.ts` and `server/admin-routes.ts` (HttpOnly signed session cookie, constant-time verification, rate limiting, and same-origin CSRF checks). For public demo instances, setting `KUMA_MIERU_THEME_DEMO_MODE=true` (when no admin token is set) enables a client-only read-only sandbox that keeps `/api/admin/*` disabled, ignores `?t=` query links, blocks external CSS `url()` requests, and previews edits strictly in `sessionStorage` with `.env`/JSON/CSS export.

## Glossary

| Concept                         | Code Identifier                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Active preset selector          | `data-km-preset`                                                                                                                |
| Geometry attributes             | `data-km-surface`, `data-km-border`, `data-km-density`, `data-km-radius`, `data-km-numeric`, `data-km-font`, `data-km-tracking` |
| Semantic dashboard tokens       | `--km-*`                                                                                                                        |
| HeroUI HSL channel tokens       | `--heroui-*`                                                                                                                    |
| Material Design 3 system tokens | `--md-sys-color-*`                                                                                                              |
| Inspector isolation boundary    | `[data-theme-playground]`                                                                                                       |
| Safe mode bypass indicator      | `data-km-safe-mode`                                                                                                             |
