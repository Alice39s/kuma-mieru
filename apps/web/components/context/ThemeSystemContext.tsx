'use client';

import {
  type CompiledTheme,
  type CustomCssDiagnostic,
  DEFAULT_THEME_DEPLOYMENT_CONFIG,
  type Md3Options,
  type ResolvedColorMode,
  THEME_ADMIN_DRAFT_SESSION_KEY,
  type ThemeConfig,
  type ThemeDeploymentConfig,
  type ThemeGeometryOverrides,
  type ThemePresetId,
  type ThemeTokenOverrides,
  createDefaultThemeConfig,
  themeConfigSchema,
} from '@/types/theme';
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

export type AdminUnlockResult =
  | { ok: true }
  | {
      ok: false;
      error: 'invalid_token' | 'rate_limited' | 'disabled' | 'network_error';
      retryAfterSeconds?: number;
    };

interface ThemeSystemContextValue {
  config: ThemeConfig;
  deployment: ThemeDeploymentConfig;
  resolvedMode: ResolvedColorMode;
  compiled: CompiledTheme;
  isAdminEnabled: boolean;
  isAdminAuthenticated: boolean;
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

function loadAdminSessionDraft(fallback: ThemeConfig): ThemeConfig {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.sessionStorage.getItem(THEME_ADMIN_DRAFT_SESSION_KEY);
    if (!raw) return fallback;
    const parsed = safeParse(themeConfigSchema, JSON.parse(raw));
    return parsed.success ? parsed.output : fallback;
  } catch {
    return fallback;
  }
}

function clearAdminSessionDraft() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(THEME_ADMIN_DRAFT_SESSION_KEY);
  } catch {
    // Ignore storage access failures.
  }
}

function readAdminUrlState() {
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

const subscribeNoop = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

export interface ThemeSystemProviderProps {
  deployment?: ThemeDeploymentConfig;
  isAdminEnabled?: boolean;
  children: ReactNode;
}

export function ThemeSystemProvider({
  deployment = DEFAULT_THEME_DEPLOYMENT_CONFIG,
  isAdminEnabled = false,
  children,
}: ThemeSystemProviderProps) {
  const { resolvedTheme } = useTheme();
  const resolvedMode: ResolvedColorMode = resolvedTheme === 'dark' ? 'dark' : 'light';
  const isHydrated = useSyncExternalStore(subscribeNoop, getClientHydrated, getServerHydrated);

  const visitorBaselineConfig = useMemo(() => createDefaultThemeConfig(deployment), [deployment]);
  const adminBaselineConfig = useMemo(
    () => createDefaultThemeConfig(deployment, { includeDeploymentCustomCss: true }),
    [deployment]
  );

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminExpiresAt, setAdminExpiresAt] = useState<number | null>(null);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);

  const [draftConfig, setDraftConfig] = useState<ThemeConfig>(adminBaselineConfig);
  const [previewConfig, setPreviewConfig] = useState<ThemeConfig | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [isSafeMode, setIsSafeMode] = useState(false);

  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PlaygroundTabId>('presets');
  const [undoStack, setUndoStack] = useState<ThemeConfig[]>([]);
  const [upstreamCustomCss, setUpstreamCustomCss] = useState('');

  const appliedVarKeysRef = useRef<Set<string>>(new Set());
  const pendingTabRef = useRef<PlaygroundTabId | undefined>(undefined);

  const effectiveSafeMode = isHydrated && isAdminAuthenticated && isSafeMode;
  const effectiveSharePreview = isHydrated && isAdminAuthenticated && previewConfig !== null;
  const effectiveShareError = isHydrated && isAdminAuthenticated ? shareError : null;
  const effectivePlaygroundOpen = isAdminAuthenticated && isPlaygroundOpen;

  // Non-admin visitors strictly render the deployment theme and ignore client drafts or ?t= params.
  const activeConfig = isAdminAuthenticated
    ? (previewConfig ?? draftConfig)
    : visitorBaselineConfig;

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
    if (
      !isAdminAuthenticated ||
      !activeConfig.customCss.enabled ||
      !activeConfig.customCss.code.trim()
    ) {
      return { valid: true, css: '', diagnostics: [] };
    }
    return compileCustomCss(activeConfig.customCss.code, {
      layer: 'km-user-css',
      protectPlayground: true,
    });
  }, [isAdminAuthenticated, activeConfig.customCss.code, activeConfig.customCss.enabled]);

  const activateAdminSessionState = useCallback(
    (expiresAt: number | null) => {
      setIsAdminAuthenticated(true);
      setAdminExpiresAt(expiresAt);
      setDraftConfig(loadAdminSessionDraft(adminBaselineConfig));
      const urlState = readAdminUrlState();
      setIsSafeMode(urlState.isSafeMode);
      setPreviewConfig(urlState.previewConfig);
      setShareError(urlState.shareError);
    },
    [adminBaselineConfig]
  );

  const clearClientAdminState = useCallback(() => {
    setIsAdminAuthenticated(false);
    setAdminExpiresAt(null);
    setIsPlaygroundOpen(false);
    setPreviewConfig(null);
    setShareError(null);
    setIsSafeMode(false);
    setUndoStack([]);
    setDraftConfig(adminBaselineConfig);
    clearAdminSessionDraft();
  }, [adminBaselineConfig]);

  // Restore an active HttpOnly admin session cookie on mount if admin auth is enabled.
  useEffect(() => {
    if (!isHydrated || !isAdminEnabled) return;
    let cancelled = false;

    void fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async res => {
        if (!res.ok) return null;
        return (await res.json()) as {
          enabled?: boolean;
          authenticated?: boolean;
          expiresAt?: number;
        };
      })
      .then(data => {
        if (cancelled || !data) return;
        if (data.enabled && data.authenticated) {
          activateAdminSessionState(typeof data.expiresAt === 'number' ? data.expiresAt : null);
        }
      })
      .catch(() => {
        // Stay locked on network error (fail-closed).
      });

    return () => {
      cancelled = true;
    };
  }, [isHydrated, isAdminEnabled, activateAdminSessionState]);

  // Auto-lock when the signed admin session reaches expiry.
  useEffect(() => {
    if (!isAdminAuthenticated || adminExpiresAt === null) return;
    const remainingMs = adminExpiresAt - Date.now();
    if (remainingMs <= 0) {
      const timer = window.setTimeout(() => {
        clearClientAdminState();
      }, 0);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      clearClientAdminState();
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [isAdminAuthenticated, adminExpiresAt, clearClientAdminState]);

  useEffect(() => {
    if (!isHydrated) return;

    const root = document.documentElement;

    if (effectiveSafeMode) {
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

    upsertStyleTag(UPSTREAM_STYLE_ID, upstreamCssResult.valid ? upstreamCssResult.css : '');

    if (!isAdminAuthenticated) {
      // Visitors strictly render server deployment CSS; never inject client-mutable CSS.
      upsertStyleTag(SERVER_STYLE_ID, serverCssResult.valid ? serverCssResult.css : '');
      upsertStyleTag(USER_STYLE_ID, '');
      return;
    }

    // Authenticated admins edit the full custom CSS draft directly without double-applying server CSS.
    upsertStyleTag(SERVER_STYLE_ID, '');
    if (!activeConfig.customCss.enabled || !activeConfig.customCss.code.trim()) {
      upsertStyleTag(USER_STYLE_ID, '');
    } else if (userCssResult.valid) {
      upsertStyleTag(USER_STYLE_ID, userCssResult.css);
    }
  }, [
    isHydrated,
    isAdminAuthenticated,
    effectiveSafeMode,
    compiled,
    resolvedMode,
    serverCssResult,
    upstreamCssResult,
    userCssResult,
    activeConfig.customCss.enabled,
    activeConfig.customCss.code,
  ]);

  // Persist admin preview draft only to sessionStorage (cleared on tab close or lock).
  useEffect(() => {
    if (!isHydrated || !isAdminAuthenticated || effectiveSharePreview || effectiveSafeMode) {
      return;
    }
    try {
      window.sessionStorage.setItem(THEME_ADMIN_DRAFT_SESSION_KEY, JSON.stringify(draftConfig));
    } catch {
      // Ignore storage quota errors in restricted browsing contexts.
    }
  }, [isHydrated, isAdminAuthenticated, effectiveSharePreview, effectiveSafeMode, draftConfig]);

  const mutateConfig = useCallback(
    (updater: (prev: ThemeConfig) => ThemeConfig) => {
      if (!isAdminAuthenticated) return;

      if (effectiveSharePreview) {
        setPreviewConfig(prev => {
          const current = prev ?? draftConfig;
          const next = updater(current);
          setUndoStack(history => [...history.slice(-(MAX_UNDO_HISTORY - 1)), current]);
          return next;
        });
        return;
      }

      setDraftConfig(current => {
        const next = updater(current);
        setUndoStack(history => [...history.slice(-(MAX_UNDO_HISTORY - 1)), current]);
        return next;
      });
    },
    [isAdminAuthenticated, effectiveSharePreview, draftConfig]
  );

  useEffect(() => {
    if (!isAdminAuthenticated) return;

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
  }, [isAdminAuthenticated, mutateConfig]);

  const openUnlockModal = useCallback(() => {
    if (!isAdminEnabled || isAdminAuthenticated) return;
    setIsUnlockModalOpen(true);
  }, [isAdminEnabled, isAdminAuthenticated]);

  const closeUnlockModal = useCallback(() => {
    pendingTabRef.current = undefined;
    setIsUnlockModalOpen(false);
  }, []);

  const unlockAdmin = useCallback(
    async (token: string): Promise<AdminUnlockResult> => {
      if (!isAdminEnabled) {
        return { ok: false, error: 'disabled' };
      }

      try {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          authenticated?: boolean;
          expiresAt?: number;
          error?: string;
          retryAfterSeconds?: number;
        };

        if (res.status === 429) {
          return {
            ok: false,
            error: 'rate_limited',
            retryAfterSeconds:
              typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
          };
        }

        if (res.status === 404) {
          return { ok: false, error: 'disabled' };
        }

        if (!res.ok || !data.authenticated) {
          return { ok: false, error: 'invalid_token' };
        }

        activateAdminSessionState(typeof data.expiresAt === 'number' ? data.expiresAt : null);
        setIsUnlockModalOpen(false);
        if (pendingTabRef.current) {
          setActiveTab(pendingTabRef.current);
          pendingTabRef.current = undefined;
        }
        setIsPlaygroundOpen(true);
        return { ok: true };
      } catch {
        return { ok: false, error: 'network_error' };
      }
    },
    [isAdminEnabled, activateAdminSessionState]
  );

  const lockAdmin = useCallback(async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch {
      // Clear local preview state even if logout request fails.
    } finally {
      clearClientAdminState();
    }
  }, [clearClientAdminState]);

  const openPlayground = useCallback(
    (tab?: PlaygroundTabId) => {
      if (!isAdminEnabled) return;
      if (!isAdminAuthenticated) {
        pendingTabRef.current = tab;
        setIsUnlockModalOpen(true);
        return;
      }
      if (tab) {
        setActiveTab(tab);
      }
      setIsPlaygroundOpen(true);
    },
    [isAdminEnabled, isAdminAuthenticated]
  );

  const closePlayground = useCallback(() => setIsPlaygroundOpen(false), []);

  const togglePlayground = useCallback(() => {
    if (!isAdminEnabled) return;
    if (!isAdminAuthenticated) {
      setIsUnlockModalOpen(true);
      return;
    }
    setIsPlaygroundOpen(prev => !prev);
  }, [isAdminEnabled, isAdminAuthenticated]);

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
    if (!isAdminAuthenticated) return;
    setPreviewConfig(null);
    setUndoStack(history => [...history.slice(-(MAX_UNDO_HISTORY - 1)), draftConfig]);
    setDraftConfig(adminBaselineConfig);
    clearAdminSessionDraft();
  }, [isAdminAuthenticated, adminBaselineConfig, draftConfig]);

  const undo = useCallback(() => {
    if (!isAdminAuthenticated) return;
    setUndoStack(history => {
      if (history.length === 0) return history;
      const previous = history[history.length - 1];
      if (effectiveSharePreview) {
        setPreviewConfig(previous);
      } else {
        setDraftConfig(previous);
      }
      return history.slice(0, -1);
    });
  }, [isAdminAuthenticated, effectiveSharePreview]);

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
    if (!isAdminAuthenticated || !previewConfig) return;
    setDraftConfig(previewConfig);
    setPreviewConfig(null);
    stripUrlParams([SHARE_QUERY_PARAM]);
  }, [isAdminAuthenticated, previewConfig, stripUrlParams]);

  const exitSharePreview = useCallback(() => {
    if (!isAdminAuthenticated) return;
    setPreviewConfig(null);
    setShareError(null);
    stripUrlParams([SHARE_QUERY_PARAM]);
  }, [isAdminAuthenticated, stripUrlParams]);

  const exitSafeMode = useCallback(() => {
    if (!isAdminAuthenticated) return;
    setIsSafeMode(false);
    stripUrlParams([SAFE_MODE_QUERY_PARAM, 'theme']);
  }, [isAdminAuthenticated, stripUrlParams]);

  const clearCustomCssAndExitSafeMode = useCallback(() => {
    if (!isAdminAuthenticated) return;
    setDraftConfig(prev => ({
      ...prev,
      customCss: { enabled: false, code: '' },
    }));
    setIsSafeMode(false);
    stripUrlParams([SAFE_MODE_QUERY_PARAM, 'theme']);
  }, [isAdminAuthenticated, stripUrlParams]);

  const contextValue = useMemo<ThemeSystemContextValue>(
    () => ({
      config: activeConfig,
      deployment,
      resolvedMode,
      compiled,
      isAdminEnabled,
      isAdminAuthenticated,
      adminExpiresAt,
      isUnlockModalOpen: isAdminEnabled && !isAdminAuthenticated && isUnlockModalOpen,
      isPlaygroundOpen: effectivePlaygroundOpen,
      activeTab,
      isSafeMode: effectiveSafeMode,
      isSharePreview: effectiveSharePreview,
      shareError: effectiveShareError,
      cssDiagnostics: userCssResult.diagnostics,
      upstreamCssDiagnostics: upstreamCssResult.diagnostics,
      hasUpstreamCss: deployment.allowUpstreamCustomCss && Boolean(upstreamCustomCss.trim()),
      canUndo: isAdminAuthenticated && undoStack.length > 0,
      openUnlockModal,
      closeUnlockModal,
      unlockAdmin,
      lockAdmin,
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
      isAdminEnabled,
      isAdminAuthenticated,
      adminExpiresAt,
      isUnlockModalOpen,
      effectivePlaygroundOpen,
      activeTab,
      effectiveSafeMode,
      effectiveSharePreview,
      effectiveShareError,
      userCssResult.diagnostics,
      upstreamCssResult.diagnostics,
      upstreamCustomCss,
      undoStack.length,
      openUnlockModal,
      closeUnlockModal,
      unlockAdmin,
      lockAdmin,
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
