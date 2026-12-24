'use client';

import { useThemeSystem } from '@/components/context/ThemeSystemContext';
import { THEME_PRESETS } from '@/config/theme-presets';
import {
  BORDER_STYLES,
  CARD_VIEW_MODES,
  CUSTOM_CSS_SNIPPETS,
  DENSITY_MODES,
  FONT_STYLES,
  LETTER_SPACINGS,
  MD3_CONTRAST_LEVELS,
  MD3_SCHEME_VARIANTS,
  MD3_SEED_SWATCHES,
  RADIUS_PRESETS,
  SURFACE_STYLES,
  THEME_PRESET_CATEGORIES,
} from '@/constants/theme';
import type { PlaygroundTabId, ThemePresetCategory, ThemePresetDefinition } from '@/types/theme';
import { contrastRatio } from '@/utils/theme/color';
import { formatCompiledThemeCss } from '@/utils/theme/compiler';
import { getThemePreset } from '@/utils/theme/defaults';
import { resolveMd3Theme } from '@/utils/theme/md3-engine';
import {
  buildShareUrl,
  exportEnvSnippet,
  exportThemeJson,
  parseThemeJson,
} from '@/utils/theme/share';
import { createThemeGist, fetchThemeFromGist, validateSafeThemeConfig } from '@kuma-mieru/theme';
import { Button, Chip, Switch, Tab, Tabs } from '@heroui/react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Dices,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  LayoutList,
  Link2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Share2,
  Sliders,
  Sparkles,
  Sun,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ColorSwatchPicker } from './ColorSwatchPicker';

const LazyCssCodeEditor = dynamic(() => import('./CssCodeEditor').then(mod => mod.CssCodeEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-[260px] items-center justify-center rounded-medium border border-divider bg-content2 text-xs text-default-500">
      Loading CSS editor...
    </div>
  ),
});

function getPresetPreviewSwatches(
  preset: ThemePresetDefinition,
  mode: 'light' | 'dark',
  md3PreviewPalette?: {
    background: string;
    surfaceCard: string;
    primary: string;
    statusUp: string;
    statusDown: string;
  }
): string[] {
  if (preset.id === 'md3' && md3PreviewPalette) {
    return [
      md3PreviewPalette.background,
      md3PreviewPalette.surfaceCard,
      md3PreviewPalette.primary,
      md3PreviewPalette.statusUp,
      md3PreviewPalette.statusDown,
    ];
  }
  const palette = preset.palettes?.[mode];
  if (!palette) {
    return ['#f8f9ff', '#eef0f9', '#3b82f6', '#15803d', '#ba1a1a'];
  }
  return [
    palette.background,
    palette.surfaceCard,
    palette.primary,
    palette.statusUp,
    palette.statusDown,
  ];
}

function getPresetStyleBadge(preset: ThemePresetDefinition): string | null {
  if (preset.category === 'windows') {
    if (preset.id === 'win95' || preset.id === 'win2k') return '3D';
    if (preset.id === 'winxp') return 'Luna';
    if (preset.id === 'win10') return 'Metro';
    if (preset.id === 'win11') return 'Mica';
  }
  if (preset.style.surfaceStyle === 'brutal') return 'Brutal';
  if (preset.style.surfaceStyle === 'clay') return 'Clay';
  if (preset.style.fontStyle === 'serif') return 'Serif';
  if (preset.style.fontStyle === 'mono') return 'Mono';
  if (preset.darkFirst) return 'Dark';
  return null;
}

function copyText(text: string, successMessage: string) {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    toast.error('Clipboard is unavailable');
    return;
  }
  void navigator.clipboard
    .writeText(text)
    .then(() => toast.success(successMessage))
    .catch(() => toast.error('Failed to copy to clipboard'));
}

export function ThemePlaygroundDrawer() {
  const t = useTranslations();
  const { theme: colorMode, setTheme: setColorMode } = useTheme();
  const {
    config,
    resolvedMode,
    compiled,
    isAdminAuthenticated,
    isDemoMode,
    canCustomizeTheme,
    isPlaygroundOpen,
    activeTab,
    cssDiagnostics,
    hasUpstreamCss,
    canUndo,
    lockAdmin,
    closePlayground,
    setActiveTab,
    setPreset,
    updateMd3,
    updateOverrides,
    clearOverrides,
    updateGeometry,
    clearGeometry,
    setCustomCssCode,
    setCustomCssEnabled,
    replaceConfig,
    resetToDefault,
    undo,
  } = useThemeSystem();

  const [isPeeking, setIsPeeking] = useState(false);
  const [presetQuery, setPresetQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ThemePresetCategory>('all');
  const [importDraft, setImportDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [gistInput, setGistInput] = useState('');
  const [gistToken, setGistToken] = useState('');
  const [wasPlaygroundOpen, setWasPlaygroundOpen] = useState(isPlaygroundOpen);
  const [isGistPublic, setIsGistPublic] = useState(false);
  const [isGistLoading, setIsGistLoading] = useState(false);
  const [gistError, setGistError] = useState<string | null>(null);
  const [lastGistUrl, setLastGistUrl] = useState<string | null>(null);

  if (wasPlaygroundOpen !== isPlaygroundOpen) {
    setWasPlaygroundOpen(isPlaygroundOpen);
    if (!isPlaygroundOpen) {
      setGistToken('');
    }
  }

  useEffect(() => {
    if (!isPlaygroundOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      if (document.querySelector('.cm-tooltip-autocomplete')) return;
      event.preventDefault();
      setGistToken('');
      closePlayground();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaygroundOpen, closePlayground]);

  const filteredPresets = useMemo(() => {
    const query = presetQuery.trim().toLowerCase();
    return THEME_PRESETS.filter(preset => {
      if (selectedCategory !== 'all' && preset.category !== selectedCategory) {
        return false;
      }
      if (!query) return true;
      return (
        preset.name.toLowerCase().includes(query) ||
        preset.id.toLowerCase().includes(query) ||
        preset.category.toLowerCase().includes(query)
      );
    });
  }, [presetQuery, selectedCategory]);

  const activePresetDef = getThemePreset(config.preset);
  const palette = compiled.resolvedPalette;
  const md3PreviewPalette = useMemo(
    () => resolveMd3Theme(config.md3, resolvedMode).palette,
    [config.md3, resolvedMode]
  );

  const md3SurfaceLadder = useMemo(() => {
    if (config.preset !== 'md3') return [];
    const vars = compiled.variables;
    return [
      { label: 'Surface', color: vars['--md-sys-color-surface'] },
      { label: 'Low', color: vars['--md-sys-color-surface-container-low'] },
      { label: 'Base', color: vars['--md-sys-color-surface-container'] },
      { label: 'High', color: vars['--md-sys-color-surface-container-high'] },
      { label: 'Highest', color: vars['--md-sys-color-surface-container-highest'] },
    ].filter((item): item is { label: string; color: string } => Boolean(item.color));
  }, [compiled.variables, config.preset]);

  const handleRandomSeed = () => {
    const hue = Math.floor(Math.random() * 360);
    const sat = 65;
    const light = 48;
    const c = (1 - Math.abs((2 * light) / 100 - 1)) * (sat / 100);
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = light / 100 - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;
    if (hue < 60) [r, g, b] = [c, x, 0];
    else if (hue < 120) [r, g, b] = [x, c, 0];
    else if (hue < 180) [r, g, b] = [0, c, x];
    else if (hue < 240) [r, g, b] = [0, x, c];
    else if (hue < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const toHex = (n: number) =>
      Math.round((n + m) * 255)
        .toString(16)
        .padStart(2, '0');
    updateMd3({ seedColor: `#${toHex(r)}${toHex(g)}${toHex(b)}` });
  };

  const handleImportJson = () => {
    const parsed = parseThemeJson(importDraft);
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    const safe = validateSafeThemeConfig(parsed.config);
    if (!safe.ok) {
      setImportError(safe.error);
      return;
    }
    setImportError(null);
    replaceConfig(safe.config);
    setImportDraft('');
    toast.success(t('playground.share.imported'));
  };

  const handleImportGist = async () => {
    const trimmedInput = gistInput.trim();
    if (!trimmedInput || isGistLoading) return;
    const submittedToken = gistToken.trim();
    if (submittedToken) {
      setGistToken('');
    }
    setIsGistLoading(true);
    setGistError(null);
    try {
      const result = await fetchThemeFromGist(trimmedInput, {
        token: submittedToken || undefined,
      });
      if (!result.ok) {
        setGistError(result.error);
        return;
      }
      replaceConfig(result.config);
      setGistInput('');
      toast.success(t('playground.share.gistImported'));
    } finally {
      setIsGistLoading(false);
    }
  };

  const handleExportGist = async () => {
    const submittedToken = gistToken.trim();
    if (!submittedToken || isGistLoading) return;
    setGistToken('');
    setIsGistLoading(true);
    setGistError(null);
    try {
      const result = await createThemeGist(config, {
        token: submittedToken,
        isPublic: isGistPublic,
        includeCompiledCss: true,
      });
      if (!result.ok) {
        setGistError(result.error);
        return;
      }
      setLastGistUrl(result.gistUrl);
      copyText(result.gistUrl, t('playground.share.gistExported'));
    } finally {
      setIsGistLoading(false);
    }
  };

  const handleDownloadJson = () => {
    const content = exportThemeJson(config);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kuma-mieru-theme-${config.preset}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const effectiveRadius = config.geometry.radius ?? activePresetDef.style.radius;
  const effectiveSurface = config.geometry.surfaceStyle ?? activePresetDef.style.surfaceStyle;
  const effectiveBorder = config.geometry.borderStyle ?? activePresetDef.style.borderStyle;
  const effectiveDensity = config.geometry.density ?? activePresetDef.style.density;
  const effectiveMonoNumeric = config.geometry.monoNumeric ?? activePresetDef.style.monoNumeric;
  const effectiveFontStyle = config.geometry.fontStyle ?? activePresetDef.style.fontStyle ?? 'sans';
  const effectiveLetterSpacing =
    config.geometry.letterSpacing ?? activePresetDef.style.letterSpacing ?? 'normal';
  const effectiveCardView = config.geometry.cardView ?? activePresetDef.style.cardView ?? 'full';

  const bgFgContrast = contrastRatio(palette.foreground, palette.background);
  const cardFgContrast = contrastRatio(palette.foreground, palette.surfaceCard);

  if (!canCustomizeTheme) return null;

  return (
    <AnimatePresence>
      {isPlaygroundOpen ? (
        <motion.aside
          data-theme-playground="drawer"
          aria-label={t('playground.title')}
          initial={{ opacity: 0, x: 24, y: 12 }}
          animate={{ opacity: isPeeking ? 0.22 : 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: 24, y: 12 }}
          transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
          className="fixed inset-x-2 bottom-2 top-auto z-[80] flex h-[76vh] flex-col overflow-hidden rounded-2xl border border-divider bg-content1 text-foreground shadow-large sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-3 sm:h-auto sm:w-[420px] sm:max-w-[calc(100vw-24px)]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-divider bg-content2/70 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <Palette className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold">{t('playground.title')}</h2>
                <div className="flex items-center gap-1.5 text-[11px] text-default-500">
                  <span className="truncate">
                    {activePresetDef.name} ·{' '}
                    {resolvedMode === 'dark' ? t('mode.dark') : t('mode.light')}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    {isAdminAuthenticated ? (
                      <Lock className="h-2.5 w-2.5" />
                    ) : (
                      <Sparkles className="h-2.5 w-2.5" />
                    )}
                    {isAdminAuthenticated
                      ? t('playground.admin.badge')
                      : t('playground.demo.badge')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label={t('playground.actions.peek')}
                title={t('playground.actions.peek')}
                onPress={() => setIsPeeking(prev => !prev)}
              >
                {isPeeking ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </Button>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                isDisabled={!canUndo}
                aria-label={t('playground.actions.undo')}
                title={t('playground.actions.undo')}
                onPress={undo}
              >
                <Undo2 className="h-4 w-4" />
              </Button>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label={t('playground.actions.reset')}
                title={t('playground.actions.reset')}
                onPress={() => {
                  resetToDefault();
                  toast.success(t('playground.actions.resetDone'));
                }}
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
              {isAdminAuthenticated ? (
                <Button
                  isIconOnly
                  size="sm"
                  variant="light"
                  aria-label={t('playground.admin.lockAction')}
                  title={t('playground.admin.lockAction')}
                  onPress={() => {
                    void lockAdmin().then(() => {
                      toast.info(t('playground.admin.lockedToast'));
                    });
                  }}
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              ) : null}
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label={t('playground.actions.close')}
                onPress={() => {
                  setGistToken('');
                  closePlayground();
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-divider px-3 pt-2">
            <Tabs
              aria-label={t('playground.title')}
              size="sm"
              variant="underlined"
              color="primary"
              selectedKey={activeTab}
              onSelectionChange={key => setActiveTab(key as PlaygroundTabId)}
              classNames={{
                base: 'w-full max-w-full',
                tabList: 'tab-scroll-list w-full max-w-full gap-1 overflow-x-auto p-0',
                tab: 'h-9 w-auto shrink-0 px-2 text-xs',
              }}
            >
              <Tab
                key="presets"
                title={
                  <div className="flex items-center gap-1">
                    <Palette className="h-3.5 w-3.5" />
                    <span>{t('playground.tabs.presets')}</span>
                  </div>
                }
              />
              <Tab
                key="md3"
                title={
                  <div className="flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t('playground.tabs.md3')}</span>
                  </div>
                }
              />
              <Tab
                key="tokens"
                title={
                  <div className="flex items-center gap-1">
                    <Sliders className="h-3.5 w-3.5" />
                    <span>{t('playground.tabs.tokens')}</span>
                  </div>
                }
              />
              <Tab
                key="css"
                title={
                  <div className="flex items-center gap-1">
                    <Code2 className="h-3.5 w-3.5" />
                    <span>CSS</span>
                  </div>
                }
              />
              <Tab
                key="share"
                title={
                  <div className="flex items-center gap-1">
                    <Share2 className="h-3.5 w-3.5" />
                    <span>{t('playground.tabs.share')}</span>
                  </div>
                }
              />
            </Tabs>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
            {activeTab === 'presets' ? (
              <div className="space-y-4">
                {/* Color Mode Selector */}
                <div className="flex items-center justify-between gap-2 rounded-medium border border-divider bg-content2/60 p-1.5">
                  {(
                    [
                      { key: 'light', icon: Sun, label: t('mode.light') },
                      { key: 'dark', icon: Moon, label: t('mode.dark') },
                      { key: 'system', icon: Monitor, label: t('mode.system') },
                    ] as const
                  ).map(item => {
                    const ModeIcon = item.icon;
                    const active = (colorMode ?? 'system') === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setColorMode(item.key)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-small px-2 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'text-default-500 hover:bg-content3 hover:text-foreground'
                        }`}
                      >
                        <ModeIcon className="h-3.5 w-3.5" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {activePresetDef.darkFirst && resolvedMode === 'light' ? (
                  <div className="flex items-center justify-between gap-2 rounded-medium border border-warning/35 bg-warning/10 px-3 py-2 text-xs">
                    <span className="text-foreground">
                      {t('playground.presets.darkFirstHint', { name: activePresetDef.name })}
                    </span>
                    <Button
                      size="sm"
                      variant="flat"
                      color="warning"
                      className="h-6 min-w-0 px-2 text-[11px]"
                      onPress={() => setColorMode('dark')}
                    >
                      {t('playground.presets.switchToDark')}
                    </Button>
                  </div>
                ) : null}

                {/* Search & Category Filter */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-default-400" />
                    <input
                      type="text"
                      value={presetQuery}
                      onChange={event => setPresetQuery(event.target.value)}
                      placeholder={t('playground.presets.searchPlaceholder', {
                        count: THEME_PRESETS.length,
                      })}
                      aria-label={t('playground.presets.searchPlaceholder', {
                        count: THEME_PRESETS.length,
                      })}
                      className="w-full rounded-small border border-divider bg-content2/60 py-1.5 pl-8 pr-7 text-xs text-foreground placeholder:text-default-400 focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                    {presetQuery ? (
                      <button
                        type="button"
                        aria-label={t('playground.presets.clearSearch')}
                        onClick={() => setPresetQuery('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-default-400 hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  <div className="tab-scroll-list flex items-center gap-1 overflow-x-auto pb-0.5">
                    {(['all', ...THEME_PRESET_CATEGORIES] as const).map(category => {
                      const active = selectedCategory === category;
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() => setSelectedCategory(category)}
                          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600 hover:bg-content2'
                          }`}
                        >
                          {t(`playground.presets.categories.${category}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Presets Grid */}
                {filteredPresets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-medium border border-dashed border-divider bg-content2/30 px-4 py-8 text-center">
                    <p className="text-xs text-default-500">
                      {t('playground.presets.emptySearch')}
                    </p>
                    <Button
                      size="sm"
                      variant="flat"
                      className="h-7 px-2.5 text-xs"
                      onPress={() => {
                        setPresetQuery('');
                        setSelectedCategory('all');
                      }}
                    >
                      {t('playground.presets.clearSearch')}
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {filteredPresets.map(preset => {
                      const isSelected = config.preset === preset.id;
                      const swatches = getPresetPreviewSwatches(
                        preset,
                        resolvedMode,
                        md3PreviewPalette
                      );
                      const styleBadge = getPresetStyleBadge(preset);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setPreset(preset.id)}
                          className={`group flex flex-col gap-2 rounded-medium border p-2.5 text-left transition-all ${
                            isSelected
                              ? 'border-primary bg-primary/10 ring-1 ring-primary'
                              : 'border-divider bg-content2/40 hover:border-primary/50 hover:bg-content2'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {preset.name}
                            </span>
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                            ) : styleBadge ? (
                              <span className="shrink-0 rounded bg-content3 px-1 py-0.5 text-[9px] font-medium text-default-500">
                                {styleBadge}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex h-4 w-full overflow-hidden rounded-small border border-divider">
                            {swatches.map((hex, idx) => (
                              <span
                                key={`${preset.id}-${idx}`}
                                className="flex-1"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {activeTab === 'md3' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.md3.seedTitle')}
                    </p>
                    <p className="text-[11px] text-default-500">
                      {t('playground.md3.seedDescription')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<Dices className="h-3.5 w-3.5" />}
                    onPress={handleRandomSeed}
                  >
                    {t('playground.md3.randomize')}
                  </Button>
                </div>

                <ColorSwatchPicker
                  label={t('playground.md3.seedLabel')}
                  value={config.md3.seedColor}
                  onChange={seedColor => updateMd3({ seedColor })}
                />

                {/* Quick seed swatches */}
                <div className="flex flex-wrap items-center gap-2">
                  {MD3_SEED_SWATCHES.map(swatch => {
                    const active = config.md3.seedColor.toLowerCase() === swatch;
                    return (
                      <button
                        key={swatch}
                        type="button"
                        aria-label={swatch}
                        onClick={() => updateMd3({ seedColor: swatch })}
                        className={`h-7 w-7 rounded-full border transition-transform hover:scale-110 ${
                          active
                            ? 'scale-110 border-foreground ring-2 ring-primary'
                            : 'border-divider'
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                    );
                  })}
                </div>

                {/* Scheme Variant */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    {t('playground.md3.variant')}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MD3_SCHEME_VARIANTS.map(variant => (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => updateMd3({ variant })}
                        className={`rounded-small border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                          config.preset === 'md3' && config.md3.variant === variant
                            ? 'border-primary bg-primary/15 text-primary'
                            : 'border-divider bg-content2/50 text-default-600 hover:bg-content2'
                        }`}
                      >
                        {t(`playground.md3.variants.${variant}`)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Contrast Level */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    {t('playground.md3.contrast')}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MD3_CONTRAST_LEVELS.map(level => {
                      const labelKey = level === 0 ? 'standard' : level === 0.5 ? 'medium' : 'high';
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => updateMd3({ contrast: level })}
                          className={`rounded-small border px-2 py-1.5 text-xs font-medium transition-colors ${
                            config.preset === 'md3' && config.md3.contrast === level
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600 hover:bg-content2'
                          }`}
                        >
                          {t(`playground.md3.contrasts.${labelKey}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Harmonize status colors */}
                <div className="flex items-center justify-between gap-3 rounded-medium border border-divider bg-content2/50 px-3 py-2.5">
                  <div>
                    <p className="text-xs font-medium text-foreground">
                      {t('playground.md3.harmonize')}
                    </p>
                    <p className="text-[11px] text-default-500">
                      {t('playground.md3.harmonizeHint')}
                    </p>
                  </div>
                  <Switch
                    size="sm"
                    isSelected={config.md3.harmonizeStatus}
                    onValueChange={harmonizeStatus => updateMd3({ harmonizeStatus })}
                    aria-label={t('playground.md3.harmonize')}
                  />
                </div>

                {/* Tonal Surface Ladder preview */}
                {md3SurfaceLadder.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.md3.surfaceLadder')}
                    </p>
                    <div className="grid grid-cols-5 overflow-hidden rounded-medium border border-divider">
                      {md3SurfaceLadder.map(step => (
                        <div
                          key={step.label}
                          className="flex flex-col items-center justify-end p-2"
                          style={{ backgroundColor: step.color }}
                        >
                          <span
                            className="rounded px-1 text-[10px] font-medium"
                            style={{ color: palette.foreground }}
                          >
                            {step.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {activeTab === 'tokens' ? (
              <div className="space-y-4">
                {/* Contrast Health Summary */}
                <div className="flex items-center justify-between rounded-medium border border-divider bg-content2/50 px-3 py-2 text-xs">
                  <span className="text-default-600">{t('playground.tokens.contrastHealth')}</span>
                  <div className="km-numeric flex items-center gap-2">
                    <Chip
                      size="sm"
                      variant="flat"
                      color={bgFgContrast >= 4.5 ? 'success' : 'warning'}
                    >
                      Page {bgFgContrast.toFixed(1)}:1
                    </Chip>
                    <Chip
                      size="sm"
                      variant="flat"
                      color={cardFgContrast >= 4.5 ? 'success' : 'warning'}
                    >
                      Card {cardFgContrast.toFixed(1)}:1
                    </Chip>
                  </div>
                </div>

                {/* Surface & Accent */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.tokens.surfaceSection')}
                    </p>
                    <Button
                      size="sm"
                      variant="light"
                      className="h-6 px-2 text-[11px]"
                      onPress={clearOverrides}
                    >
                      {t('playground.tokens.resetColors')}
                    </Button>
                  </div>

                  <ColorSwatchPicker
                    label={t('playground.tokens.background')}
                    value={palette.background}
                    onChange={background => updateOverrides({ background })}
                  />
                  <ColorSwatchPicker
                    label={t('playground.tokens.surfaceCard')}
                    value={palette.surfaceCard}
                    onChange={surfaceCard => updateOverrides({ surfaceCard })}
                  />
                  <ColorSwatchPicker
                    label={t('playground.tokens.foreground')}
                    value={palette.foreground}
                    contrastAgainst={palette.surfaceCard}
                    fixLabel={t('playground.tokens.fixAa')}
                    onChange={foreground => updateOverrides({ foreground })}
                  />
                  <ColorSwatchPicker
                    label={t('playground.tokens.primary')}
                    value={palette.primary}
                    contrastAgainst={palette.surfaceCard}
                    fixLabel={t('playground.tokens.fixAa')}
                    onChange={primary => updateOverrides({ primary })}
                  />
                  <ColorSwatchPicker
                    label={t('playground.tokens.divider')}
                    value={palette.border}
                    onChange={divider => updateOverrides({ divider })}
                  />
                </div>

                {/* Monitor Status Colors */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    {t('playground.tokens.statusSection')}
                  </p>
                  <ColorSwatchPicker
                    label={t('node.online')}
                    value={palette.statusUp}
                    contrastAgainst={palette.surfaceCard}
                    fixLabel={t('playground.tokens.fixAa')}
                    onChange={statusUp => updateOverrides({ statusUp })}
                  />
                  <ColorSwatchPicker
                    label={t('node.offline')}
                    value={palette.statusDown}
                    contrastAgainst={palette.surfaceCard}
                    fixLabel={t('playground.tokens.fixAa')}
                    onChange={statusDown => updateOverrides({ statusDown })}
                  />
                  <ColorSwatchPicker
                    label={t('node.pending')}
                    value={palette.statusPending}
                    contrastAgainst={palette.surfaceCard}
                    fixLabel={t('playground.tokens.fixAa')}
                    onChange={statusPending => updateOverrides({ statusPending })}
                  />
                  <ColorSwatchPicker
                    label={t('node.maintenance')}
                    value={palette.statusMaintenance}
                    contrastAgainst={palette.surfaceCard}
                    fixLabel={t('playground.tokens.fixAa')}
                    onChange={statusMaintenance => updateOverrides({ statusMaintenance })}
                  />
                </div>

                {/* Geometry & Typography */}
                <div className="space-y-3 border-t border-divider pt-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.tokens.geometrySection')}
                    </p>
                    <Button
                      size="sm"
                      variant="light"
                      className="h-6 px-2 text-[11px]"
                      onPress={clearGeometry}
                    >
                      {t('playground.tokens.resetGeometry')}
                    </Button>
                  </div>

                  {/* Radius */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.radius')}
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {RADIUS_PRESETS.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ radius: option })}
                          className={`rounded-small border px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveRadius === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {t(`playground.tokens.radiusOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Surface Shadow Style */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.surfaceStyle')}
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {SURFACE_STYLES.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ surfaceStyle: option })}
                          className={`rounded-small border px-1.5 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveSurface === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {t(`playground.tokens.surfaceOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Border */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.borderStyle')}
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {BORDER_STYLES.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ borderStyle: option })}
                          className={`rounded-small border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveBorder === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {t(`playground.tokens.borderOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font Style */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.fontStyle')}
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {FONT_STYLES.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ fontStyle: option })}
                          className={`rounded-small border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveFontStyle === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {t(`playground.tokens.fontOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Letter Spacing */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.letterSpacing')}
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {LETTER_SPACINGS.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ letterSpacing: option })}
                          className={`rounded-small border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveLetterSpacing === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {t(`playground.tokens.trackingOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Density */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.density')}
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {DENSITY_MODES.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ density: option })}
                          className={`rounded-small border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveDensity === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {t(`playground.tokens.densityOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Card View Mode */}
                  <div className="space-y-1">
                    <span className="text-[11px] text-default-500">
                      {t('playground.tokens.cardView')}
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {CARD_VIEW_MODES.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => updateGeometry({ cardView: option })}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-small border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                            effectiveCardView === option
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-divider bg-content2/50 text-default-600'
                          }`}
                        >
                          {option === 'full' ? (
                            <LayoutGrid size={13} aria-hidden="true" />
                          ) : (
                            <LayoutList size={13} aria-hidden="true" />
                          )}
                          {t(`playground.tokens.cardViewOptions.${option}`)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mono Numeric */}
                  <div className="flex items-center justify-between rounded-medium border border-divider bg-content2/50 px-3 py-2">
                    <span className="text-xs font-medium text-foreground">
                      {t('playground.tokens.monoNumeric')}
                    </span>
                    <Switch
                      size="sm"
                      isSelected={effectiveMonoNumeric}
                      onValueChange={monoNumeric => updateGeometry({ monoNumeric })}
                      aria-label={t('playground.tokens.monoNumeric')}
                    />
                  </div>
                </div>
              </div>
            ) : null}

            {activeTab === 'css' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-medium border border-divider bg-content2/50 px-3 py-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.css.enable')}
                    </p>
                    <p className="text-[11px] text-default-500">
                      {isDemoMode
                        ? t('playground.css.demoEscapeHint')
                        : t('playground.css.escapeHint')}
                    </p>
                  </div>
                  <Switch
                    size="sm"
                    isSelected={config.customCss.enabled}
                    onValueChange={setCustomCssEnabled}
                    aria-label={t('playground.css.enable')}
                  />
                </div>

                {hasUpstreamCss ? (
                  <div className="rounded-small border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] text-foreground">
                    {t('playground.css.upstreamActive')}
                  </div>
                ) : null}

                {/* Quick Snippets */}
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_CSS_SNIPPETS.map(snippet => (
                    <Button
                      key={snippet.id}
                      size="sm"
                      variant="flat"
                      className="h-6 px-2 text-[11px]"
                      onPress={() => {
                        const prefix = config.customCss.code.trim()
                          ? `${config.customCss.code.trim()}\n\n`
                          : '';
                        setCustomCssCode(`${prefix}${snippet.code}`);
                      }}
                    >
                      + {t(snippet.labelKey)}
                    </Button>
                  ))}
                </div>

                <LazyCssCodeEditor
                  value={config.customCss.code}
                  onChange={setCustomCssCode}
                  mode={resolvedMode}
                  placeholderText={t('playground.css.placeholder')}
                  blockExternalUrls={isDemoMode}
                />

                {cssDiagnostics.length > 0 ? (
                  <div className="space-y-1.5 rounded-medium border border-danger/35 bg-danger/10 p-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-danger">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{t('playground.css.diagnosticsTitle')}</span>
                    </div>
                    <ul className="space-y-1 text-[11px] text-foreground">
                      {cssDiagnostics.map((diag, idx) => (
                        <li key={`${diag.line}-${diag.column}-${idx}`} className="km-numeric">
                          L{diag.line}:C{diag.column} — {diag.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-[11px] text-default-500">
                    {t('playground.css.autocompleteHint')}
                  </p>
                )}
              </div>
            ) : null}

            {activeTab === 'share' ? (
              <div className="space-y-4">
                {/* Stateless Deployment Export (Primary) */}
                <div className="space-y-2 rounded-medium border border-primary/30 bg-primary/5 p-3">
                  <p className="text-xs font-semibold text-foreground">
                    {isAdminAuthenticated
                      ? t('playground.admin.deployTitle')
                      : t('playground.demo.deployTitle')}
                  </p>
                  <p className="text-[11px] leading-relaxed text-default-500">
                    {isAdminAuthenticated
                      ? t('playground.admin.deployDescription')
                      : t('playground.demo.deployDescription')}
                  </p>
                  <Button
                    size="sm"
                    color="primary"
                    variant="solid"
                    className="w-full"
                    startContent={<Copy className="h-3.5 w-3.5" />}
                    onPress={() =>
                      copyText(exportEnvSnippet(config), t('playground.share.envCopied'))
                    }
                  >
                    {t('playground.share.copyEnv')}
                  </Button>
                </div>

                {/* Share Link (Admin-to-Admin preview only; disabled in public demo sandbox) */}
                {isAdminAuthenticated ? (
                  <div className="space-y-2 rounded-medium border border-divider bg-content2/50 p-3">
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.share.linkTitle')}
                    </p>
                    <p className="text-[11px] text-default-500">
                      {t('playground.share.linkDescription')}
                    </p>
                    <Button
                      size="sm"
                      variant="flat"
                      className="w-full"
                      startContent={<Link2 className="h-3.5 w-3.5" />}
                      onPress={() => {
                        const url = buildShareUrl(window.location.href, config);
                        copyText(url, t('playground.share.linkCopied'));
                      }}
                    >
                      {t('playground.share.copyLink')}
                    </Button>
                  </div>
                ) : null}

                {/* Export Actions */}
                <div className="space-y-2 rounded-medium border border-divider bg-content2/50 p-3">
                  <p className="text-xs font-semibold text-foreground">
                    {t('playground.share.exportTitle')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="flat"
                      startContent={<Copy className="h-3.5 w-3.5" />}
                      onPress={() =>
                        copyText(exportThemeJson(config), t('playground.share.jsonCopied'))
                      }
                    >
                      {t('playground.share.copyJson')}
                    </Button>
                    <Button
                      size="sm"
                      variant="flat"
                      startContent={<Download className="h-3.5 w-3.5" />}
                      onPress={handleDownloadJson}
                    >
                      {t('playground.share.downloadJson')}
                    </Button>
                    <Button
                      size="sm"
                      variant="flat"
                      className="col-span-2"
                      startContent={<Code2 className="h-3.5 w-3.5" />}
                      onPress={() =>
                        copyText(
                          formatCompiledThemeCss(
                            config,
                            config.customCss.enabled ? config.customCss.code : undefined
                          ),
                          t('playground.share.cssCopied')
                        )
                      }
                    >
                      {t('playground.share.copyCss')}
                    </Button>
                  </div>
                </div>

                {/* GitHub Gist Sync (CSS + whitelisted theme config only) */}
                <div className="space-y-2.5 rounded-medium border border-divider bg-content2/50 p-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-foreground">
                      {t('playground.share.gistTitle')}
                    </p>
                    <p className="text-[11px] leading-relaxed text-default-500">
                      {t('playground.share.gistDescription')}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={gistInput}
                      onChange={event => {
                        setGistInput(event.target.value);
                        setGistError(null);
                      }}
                      placeholder={t('playground.share.gistImportPlaceholder')}
                      className="w-full rounded-small border border-divider bg-content1 px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                    <Button
                      size="sm"
                      variant="flat"
                      color="primary"
                      className="w-full"
                      isLoading={isGistLoading}
                      isDisabled={!gistInput.trim() || isGistLoading}
                      startContent={<Download className="h-3.5 w-3.5" />}
                      onPress={() => {
                        void handleImportGist();
                      }}
                    >
                      {t('playground.share.gistImportAction')}
                    </Button>
                  </div>

                  <div className="space-y-1.5 border-t border-divider pt-2.5">
                    <input
                      type="password"
                      autoComplete="off"
                      value={gistToken}
                      onChange={event => {
                        setGistToken(event.target.value);
                        setGistError(null);
                      }}
                      placeholder={t('playground.share.gistTokenPlaceholder')}
                      className="w-full rounded-small border border-divider bg-content1 px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <Switch size="sm" isSelected={isGistPublic} onValueChange={setIsGistPublic}>
                        <span className="text-[11px] text-default-600">
                          {t('playground.share.gistPublicToggle')}
                        </span>
                      </Switch>
                      <Button
                        size="sm"
                        variant="flat"
                        isLoading={isGistLoading}
                        isDisabled={!gistToken.trim() || isGistLoading}
                        startContent={<Upload className="h-3.5 w-3.5" />}
                        onPress={() => {
                          void handleExportGist();
                        }}
                      >
                        {t('playground.share.gistExportAction')}
                      </Button>
                    </div>
                  </div>

                  {gistError ? <p className="text-[11px] text-danger">{gistError}</p> : null}

                  {lastGistUrl ? (
                    <a
                      href={lastGistUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      <span>{t('playground.share.gistOpenLink')}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>

                {/* Import JSON */}
                <div className="space-y-2 rounded-medium border border-divider bg-content2/50 p-3">
                  <p className="text-xs font-semibold text-foreground">
                    {t('playground.share.importTitle')}
                  </p>
                  <textarea
                    value={importDraft}
                    onChange={event => {
                      setImportDraft(event.target.value);
                      setImportError(null);
                    }}
                    rows={4}
                    placeholder={t('playground.share.importPlaceholder')}
                    className="w-full rounded-small border border-divider bg-content1 p-2 font-mono text-xs text-foreground focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  {importError ? <p className="text-[11px] text-danger">{importError}</p> : null}
                  <Button
                    size="sm"
                    variant="flat"
                    color="primary"
                    isDisabled={!importDraft.trim()}
                    startContent={<Upload className="h-3.5 w-3.5" />}
                    onPress={handleImportJson}
                  >
                    {t('playground.share.importAction')}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
