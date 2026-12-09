'use client';

import {
  type CompiledTheme,
  type CustomCssDiagnostic,
  DEFAULT_THEME_DEPLOYMENT_CONFIG,
  type Md3Options,
  type ResolvedColorMode,
  THEME_BOOT_CACHE_KEY,
  THEME_STORAGE_KEY,
  type ThemeConfig,
  type ThemeDeploymentConfig,
  type ThemeGeometryOverrides,
  type ThemePresetId,
  type ThemeTokenOverrides,
  createDefaultThemeConfig,
  themeConfigSchema,
} from '@/types/theme';
import { createThemeBootSnapshot } from '@/utils/theme/boot-script';
import { compileTheme } from '@/utils/theme/compiler';
import { compileCustomCss } from '@/utils/theme/custom-css';
import {
  SAFE_MODE_QUERY_PARAM,
  SHARE_QUERY_PARAM,
  decodeThemeSharePayload,
} from '@/utils/theme/share';
import { useTheme } from 'next-themes';
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Toaster, toast } from 'sonner';
import { parse, safeParse } from 'valibot';

export type PlaygroundTabId = 'presets' | 'md3' | 'tokens' | 'css' | 'share';

interface ThemeSystemContextValue {
  config: ThemeConfig;
  deployment: ThemeDeploymentConfig;
  resolvedMode: ResolvedColorMode;
  compiled: CompiledTheme;
  isPlaygroundOpen: boolean;
  activeTab: PlaygroundTabId;
  isSafeMode: boolean;
  isSharePreview: boolean;
  shareError: string | null;
  cssDiagnostics: CustomCssDiagnostic[];
  upstreamCssDiagnostics: CustomCssDiagnostic[];
  hasUpstreamCss: boolean;
  canUndo: boolean;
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

const ThemeSystemContext = createContext<ThemeSystemContextValue | null>(null);

const MAX_UNDO_HISTORY = 24;
const SERVER_STYLE_ID = 'km-server-custom-css';
const UPSTREAM_STYLE_ID = 'km-upstream-custom-css';
const USER_STYLE_ID = 'km-user-custom-css';

function upsertStyleTag(id: string, css: string) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id);

  if (!css.trim()) {
    existing?.remove();
    return;
  }

  const styleEl = existing instanceof HTMLStyleElement ? existing : document.createElement('style');
  styleEl.id = id;
  styleEl.textContent = css;
  if (!styleEl.parentNode) {
    document.head.appendChild(styleEl);
  }
}

function updateThemeColorMeta(color: string) {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-km-dynamic]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.setAttribute('data-km-dynamic', 'true');
    document.head.appendChild(meta);
  }
  meta.content = color;
}

function loadStoredConfig(fallback: ThemeConfig): ThemeConfig {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = safeParse(themeConfigSchema, JSON.parse(raw));
    return parsed.success ? parsed.output : fallback;
  } catch {
    return fallback;
  }
}

const subscribeNoop = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function readInitialUrlState() {
  if (typeof window === 'undefined') {
    return {
      isSafeMode: false,
      previewConfig: null as ThemeConfig | null,
      shareError: null as string | null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const isSafeMode = params.get(SAFE_MODE_QUERY_PARAM) === '1' || params.get('theme') === 'safe';
  const sharedParam = params.get(SHARE_QUERY_PARAM);

  if (sharedParam && !isSafeMode) {
    const decoded = decodeThemeSharePayload(sharedParam);
    if (decoded.ok) {
      return { isSafeMode, previewConfig: decoded.config, shareError: null };
    }
    return { isSafeMode, previewConfig: null, shareError: decoded.error };
  }

  return { isSafeMode, previewConfig: null, shareError: null };
}

export interface ThemeSystemProviderProps {
  deployment?: ThemeDeploymentConfig;
  children: ReactNode;
}

export function ThemeSystemProvider({
  deployment = DEFAULT_THEME_DEPLOYMENT_CONFIG,
  children,
}: ThemeSystemProviderProps) {
  const { resolvedTheme } = useTheme();
  const resolvedMode: ResolvedColorMode = resolvedTheme === 'dark' ? 'dark' : 'light';
  const isHydrated = useSyncExternalStore(subscribeNoop, getClientHydrated, getServerHydrated);

  const baselineConfig = useMemo(() => createDefaultThemeConfig(deployment), [deployment]);

  const [savedConfig, setSavedConfig] = useState<ThemeConfig>(() =>
    loadStoredConfig(baselineConfig)
  );
  const [previewConfig, setPreviewConfig] = useState<ThemeConfig | null>(
    () => readInitialUrlState().previewConfig
  );
  const [shareError, setShareError] = useState<string | null>(
    () => readInitialUrlState().shareError
  );
  const [isSafeMode, setIsSafeMode] = useState<boolean>(() => readInitialUrlState().isSafeMode);

  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PlaygroundTabId>('presets');
  const [undoStack, setUndoStack] = useState<ThemeConfig[]>([]);
  const [upstreamCustomCss, setUpstreamCustomCss] = useState('');

  const appliedVarKeysRef = useRef<Set<string>>(new Set());
  const lastValidUserCssRef = useRef<string>('');

  const activeConfig = previewConfig ?? savedConfig;
  const isSharePreview = previewConfig !== null;

  const compiledLight = useMemo(() => compileTheme(activeConfig, 'light'), [activeConfig]);
  const compiledDark = useMemo(() => compileTheme(activeConfig, 'dark'), [activeConfig]);
  const compiled = resolvedMode === 'dark' ? compiledDark : compiledLight;

  const serverCssResult = useMemo(
    () =>
      compileCustomCss(deployment.customCss, {
        layer: 'km-server-css',
        protectPlayground: true,
      }),
    [deployment.customCss]
  );

  const upstreamCssResult = useMemo(() => {
    if (!deployment.allowUpstreamCustomCss || !upstreamCustomCss.trim()) {
      return { valid: true, css: '', diagnostics: [] };
    }
    return compileCustomCss(upstreamCustomCss, {
      layer: 'km-server-css',
      protectPlayground: true,
    });
  }, [deployment.allowUpstreamCustomCss, upstreamCustomCss]);

  const userCssResult = useMemo(() => {
    if (!activeConfig.customCss.enabled || !activeConfig.customCss.code.trim()) {
      return { valid: true, css: '', diagnostics: [] };
    }
    return compileCustomCss(activeConfig.customCss.code, {
      layer: 'km-user-css',
      protectPlayground: true,
    });
  }, [activeConfig.customCss.code, activeConfig.customCss.enabled]);

  useEffect(() => {
    if (!isHydrated) return;

    const root = document.documentElement;

    if (isSafeMode) {
      root.setAttribute('data-km-safe-mode', 'true');
      root.removeAttribute('data-km-preset');
      root.removeAttribute('data-km-surface');
      root.removeAttribute('data-km-border');
      root.removeAttribute('data-km-density');
      root.removeAttribute('data-km-radius');
      root.removeAttribute('data-km-numeric');

      for (const key of appliedVarKeysRef.current) {
        root.style.removeProperty(key);
      }
      appliedVarKeysRef.current.clear();

      upsertStyleTag(SERVER_STYLE_ID, '');
      upsertStyleTag(UPSTREAM_STYLE_ID, '');
      upsertStyleTag(USER_STYLE_ID, '');
      root.style.colorScheme = resolvedMode;
      return;
    }

    root.removeAttribute('data-km-safe-mode');

    for (const [attr, value] of Object.entries(compiled.attributes)) {
      root.setAttribute(attr, value);
    }

    const nextKeys = new Set(Object.keys(compiled.variables));
    for (const oldKey of appliedVarKeysRef.current) {
      if (!nextKeys.has(oldKey)) {
        root.style.removeProperty(oldKey);
      }
    }

    for (const [key, value] of Object.entries(compiled.variables)) {
      root.style.setProperty(key, value);
    }
    appliedVarKeysRef.current = nextKeys;

    root.style.colorScheme = resolvedMode;
    updateThemeColorMeta(compiled.themeColor);

    upsertStyleTag(SERVER_STYLE_ID, serverCssResult.valid ? serverCssResult.css : '');
    upsertStyleTag(UPSTREAM_STYLE_ID, upstreamCssResult.valid ? upstreamCssResult.css : '');

    if (!activeConfig.customCss.enabled || !activeConfig.customCss.code.trim()) {
      lastValidUserCssRef.current = '';
      upsertStyleTag(USER_STYLE_ID, '');
    } else if (userCssResult.valid) {
      lastValidUserCssRef.current = userCssResult.css;
      upsertStyleTag(USER_STYLE_ID, userCssResult.css);
    }
  }, [
    isHydrated,
    isSafeMode,
    compiled,
    resolvedMode,
    serverCssResult,
    upstreamCssResult,
    userCssResult,
    activeConfig.customCss.enabled,
    activeConfig.customCss.code,
  ]);

  useEffect(() => {
    if (!isHydrated || isSharePreview || isSafeMode) return;

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(savedConfig));
      const userCssForBoot =
        savedConfig.customCss.enabled && userCssResult.valid ? userCssResult.css : '';
      const snapshot = createThemeBootSnapshot(compiledLight, compiledDark, userCssForBoot);
      window.localStorage.setItem(THEME_BOOT_CACHE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors in restricted browsing contexts.
    }
  }, [
    isHydrated,
    isSharePreview,
    isSafeMode,
    savedConfig,
    compiledLight,
    compiledDark,
    userCssResult,
  ]);

  const mutateConfig = useCallback(
    (updater: (prev: ThemeConfig) => ThemeConfig) => {
      if (isSharePreview) {
        setPreviewConfig(prev => {
          const current = prev ?? savedConfig;
          const next = updater(current);
          setUndoStack(history => [...history.slice(-(MAX_UNDO_HISTORY - 1)), current]);
          return next;
        });
        return;
      }

      setSavedConfig(current => {
        const next = updater(current);
        setUndoStack(history => [...history.slice(-(MAX_UNDO_HISTORY - 1)), current]);
        return next;
      });
    },
    [isSharePreview, savedConfig]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === 'r') {
        event.preventDefault();
        mutateConfig(prev => ({
          ...prev,
          customCss: { ...prev.customCss, enabled: false },
        }));
        toast.info('Custom CSS disabled (Alt+Shift+R)');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mutateConfig]);

  const openPlayground = useCallback((tab?: PlaygroundTabId) => {
    if (tab) {
      setActiveTab(tab);
    }
    setIsPlaygroundOpen(true);
  }, []);

  const closePlayground = useCallback(() => setIsPlaygroundOpen(false), []);
  const togglePlayground = useCallback(() => setIsPlaygroundOpen(prev => !prev), []);

  const setPreset = useCallback(
    (preset: ThemePresetId) => {
      mutateConfig(prev => ({
        ...prev,
        preset,
        overrides: {},
      }));
    },
    [mutateConfig]
  );

  const updateMd3 = useCallback(
    (patch: Partial<Md3Options>) => {
      mutateConfig(prev => ({
        ...prev,
        preset: 'md3',
        md3: { ...prev.md3, ...patch },
      }));
    },
    [mutateConfig]
  );

  const updateOverrides = useCallback(
    (patch: Partial<ThemeTokenOverrides>) => {
      mutateConfig(prev => ({
        ...prev,
        overrides: { ...prev.overrides, ...patch },
      }));
    },
    [mutateConfig]
  );

  const clearOverrides = useCallback(() => {
    mutateConfig(prev => ({ ...prev, overrides: {} }));
  }, [mutateConfig]);

  const updateGeometry = useCallback(
    (patch: Partial<ThemeGeometryOverrides>) => {
      mutateConfig(prev => ({
        ...prev,
        geometry: { ...prev.geometry, ...patch },
      }));
    },
    [mutateConfig]
  );

  const clearGeometry = useCallback(() => {
    mutateConfig(prev => ({ ...prev, geometry: {} }));
  }, [mutateConfig]);

  const setCustomCssCode = useCallback(
    (code: string) => {
      mutateConfig(prev => ({
        ...prev,
        customCss: { ...prev.customCss, code },
      }));
    },
    [mutateConfig]
  );

  const setCustomCssEnabled = useCallback(
    (enabled: boolean) => {
      mutateConfig(prev => ({
        ...prev,
        customCss: { ...prev.customCss, enabled },
      }));
    },
    [mutateConfig]
  );

  const replaceConfig = useCallback(
    (next: ThemeConfig) => {
      mutateConfig(() => parse(themeConfigSchema, next));
    },
    [mutateConfig]
  );

  const resetToDefault = useCallback(() => {
    setPreviewConfig(null);
    setUndoStack(history => [...history.slice(-(MAX_UNDO_HISTORY - 1)), savedConfig]);
    setSavedConfig(baselineConfig);
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      window.localStorage.removeItem(THEME_BOOT_CACHE_KEY);
    } catch {
      // Ignore storage access failures.
    }
  }, [baselineConfig, savedConfig]);

  const undo = useCallback(() => {
    setUndoStack(history => {
      if (history.length === 0) return history;
      const previous = history[history.length - 1];
      if (isSharePreview) {
        setPreviewConfig(previous);
      } else {
        setSavedConfig(previous);
      }
      return history.slice(0, -1);
    });
  }, [isSharePreview]);

  const stripUrlParams = useCallback((keys: string[]) => {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of keys) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const applySharePreview = useCallback(() => {
    if (!previewConfig) return;
    setSavedConfig(previewConfig);
    setPreviewConfig(null);
    stripUrlParams([SHARE_QUERY_PARAM]);
  }, [previewConfig, stripUrlParams]);

  const exitSharePreview = useCallback(() => {
    setPreviewConfig(null);
    setShareError(null);
    stripUrlParams([SHARE_QUERY_PARAM]);
  }, [stripUrlParams]);

  const exitSafeMode = useCallback(() => {
    setIsSafeMode(false);
    stripUrlParams([SAFE_MODE_QUERY_PARAM, 'theme']);
  }, [stripUrlParams]);

  const clearCustomCssAndExitSafeMode = useCallback(() => {
    setSavedConfig(prev => ({
      ...prev,
      customCss: { enabled: false, code: '' },
    }));
    setIsSafeMode(false);
    stripUrlParams([SAFE_MODE_QUERY_PARAM, 'theme']);
  }, [stripUrlParams]);

  const contextValue = useMemo<ThemeSystemContextValue>(
    () => ({
      config: activeConfig,
      deployment,
      resolvedMode,
      compiled,
      isPlaygroundOpen,
      activeTab,
      isSafeMode: isHydrated && isSafeMode,
      isSharePreview: isHydrated && isSharePreview,
      shareError: isHydrated ? shareError : null,
      cssDiagnostics: userCssResult.diagnostics,
      upstreamCssDiagnostics: upstreamCssResult.diagnostics,
      hasUpstreamCss: deployment.allowUpstreamCustomCss && Boolean(upstreamCustomCss.trim()),
      canUndo: undoStack.length > 0,
      openPlayground,
      closePlayground,
      togglePlayground,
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
      applySharePreview,
      exitSharePreview,
      exitSafeMode,
      clearCustomCssAndExitSafeMode,
      setUpstreamCustomCss,
    }),
    [
      activeConfig,
      deployment,
      resolvedMode,
      compiled,
      isPlaygroundOpen,
      activeTab,
      isHydrated,
      isSafeMode,
      isSharePreview,
      shareError,
      userCssResult.diagnostics,
      upstreamCssResult.diagnostics,
      upstreamCustomCss,
      undoStack.length,
      openPlayground,
      closePlayground,
      togglePlayground,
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
      applySharePreview,
      exitSharePreview,
      exitSafeMode,
      clearCustomCssAndExitSafeMode,
    ]
  );

  return (
    <ThemeSystemContext.Provider value={contextValue}>
      {children}
      <Toaster position="top-center" richColors theme={resolvedMode} />
    </ThemeSystemContext.Provider>
  );
}

export function useThemeSystem(): ThemeSystemContextValue {
  const ctx = useContext(ThemeSystemContext);
  if (!ctx) {
    throw new Error('useThemeSystem must be used within ThemeSystemProvider');
  }
  return ctx;
}
