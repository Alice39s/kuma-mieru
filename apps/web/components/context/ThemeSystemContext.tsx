'use client';

import { themeConfigSchema } from '@/config/theme-schemas';
import { ADMIN_API_ROUTES } from '@/constants/admin';
import {
  DEFAULT_THEME_DEPLOYMENT_CONFIG,
  MAX_THEME_UNDO_HISTORY,
  THEME_ADMIN_DRAFT_SESSION_KEY,
  THEME_QUERY_PARAMS,
  THEME_STYLE_IDS,
} from '@/constants/theme';
import type { AdminLoginResponse, AdminSessionResponse, AdminUnlockResult } from '@/types/admin';
import type {
  Md3Options,
  PlaygroundTabId,
  ResolvedColorMode,
  ThemeAccessMode,
  ThemeConfig,
  ThemeGeometryOverrides,
  ThemePresetId,
  ThemeSystemContextValue,
  ThemeSystemProviderProps,
  ThemeTokenOverrides,
} from '@/types/theme';
import { compileTheme } from '@/utils/theme/compiler';
import { compileCustomCss } from '@/utils/theme/custom-css';
import { createDefaultThemeConfig } from '@/utils/theme/defaults';
import { decodeThemeSharePayload } from '@/utils/theme/share';
import { useTheme } from 'next-themes';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Toaster, toast } from 'sonner';
import { parse, safeParse } from 'valibot';

const ThemeSystemContext = createContext<ThemeSystemContextValue | null>(null);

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
    document.head.prepend(meta);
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
  const isSafeMode =
    params.get(THEME_QUERY_PARAMS.safe) === '1' || params.get(THEME_QUERY_PARAMS.theme) === 'safe';
  const sharedParam = params.get(THEME_QUERY_PARAMS.share);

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
interface ThemeEditorReducerState {
  draftConfig: ThemeConfig;
  previewConfig: ThemeConfig | null;
  undoStack: ThemeConfig[];
  cssResetNonce: number;
  hasRestoredDemoDraft: boolean;
}

type ThemeEditorAction =
  | { type: 'load_draft'; config: ThemeConfig; previewConfig?: ThemeConfig | null }
  | { type: 'clear_admin'; baseline: ThemeConfig }
  | {
      type: 'mutate';
      isSharePreview: boolean;
      updater: (prev: ThemeConfig) => ThemeConfig;
      resetInvalidCss?: boolean;
    }
  | { type: 'reset_default'; baseline: ThemeConfig; isSharePreview: boolean }
  | { type: 'undo'; isSharePreview: boolean }
  | { type: 'apply_share_preview' }
  | { type: 'exit_share_preview' }
  | { type: 'clear_custom_css_safe_mode' };

function pushUndoSnapshot(stack: ThemeConfig[], snapshot: ThemeConfig): ThemeConfig[] {
  const prev = stack[stack.length - 1];
  if (prev && JSON.stringify(prev) === JSON.stringify(snapshot)) {
    return stack;
  }
  return [...stack.slice(-(MAX_THEME_UNDO_HISTORY - 1)), snapshot];
}

function themeEditorReducer(
  state: ThemeEditorReducerState,
  action: ThemeEditorAction
): ThemeEditorReducerState {
  switch (action.type) {
    case 'load_draft':
      return {
        draftConfig: action.config,
        previewConfig:
          action.previewConfig !== undefined ? action.previewConfig : state.previewConfig,
        undoStack: [],
        cssResetNonce: state.cssResetNonce + 1,
        hasRestoredDemoDraft: true,
      };
    case 'clear_admin':
      return {
        draftConfig: action.baseline,
        previewConfig: null,
        undoStack: [],
        cssResetNonce: state.cssResetNonce + 1,
        hasRestoredDemoDraft: state.hasRestoredDemoDraft,
      };
    case 'mutate': {
      const current = action.isSharePreview
        ? (state.previewConfig ?? state.draftConfig)
        : state.draftConfig;
      const next = action.updater(current);
      if (JSON.stringify(current) === JSON.stringify(next)) {
        return state;
      }
      const nextStack = pushUndoSnapshot(state.undoStack, current);
      const nextNonce = action.resetInvalidCss ? state.cssResetNonce + 1 : state.cssResetNonce;
      if (action.isSharePreview) {
        return {
          ...state,
          previewConfig: next,
          undoStack: nextStack,
          cssResetNonce: nextNonce,
        };
      }
      return {
        ...state,
        draftConfig: next,
        undoStack: nextStack,
        cssResetNonce: nextNonce,
      };
    }
    case 'reset_default': {
      const active = action.isSharePreview
        ? (state.previewConfig ?? state.draftConfig)
        : state.draftConfig;
      return {
        draftConfig: action.baseline,
        previewConfig: null,
        undoStack: pushUndoSnapshot(state.undoStack, active),
        cssResetNonce: state.cssResetNonce + 1,
        hasRestoredDemoDraft: state.hasRestoredDemoDraft,
      };
    }
    case 'undo': {
      if (state.undoStack.length === 0) return state;
      const previous = state.undoStack[state.undoStack.length - 1];
      const remaining = state.undoStack.slice(0, -1);
      if (action.isSharePreview) {
        return {
          ...state,
          previewConfig: previous,
          undoStack: remaining,
          cssResetNonce: state.cssResetNonce + 1,
        };
      }
      return {
        ...state,
        draftConfig: previous,
        undoStack: remaining,
        cssResetNonce: state.cssResetNonce + 1,
      };
    }
    case 'apply_share_preview':
      if (!state.previewConfig) return state;
      return {
        draftConfig: state.previewConfig,
        previewConfig: null,
        undoStack: [],
        cssResetNonce: state.cssResetNonce + 1,
        hasRestoredDemoDraft: state.hasRestoredDemoDraft,
      };
    case 'exit_share_preview':
      return {
        ...state,
        previewConfig: null,
        undoStack: [],
        cssResetNonce: state.cssResetNonce + 1,
      };
    case 'clear_custom_css_safe_mode':
      return {
        ...state,
        draftConfig: {
          ...state.draftConfig,
          customCss: { enabled: false, code: '' },
        },
        cssResetNonce: state.cssResetNonce + 1,
      };
  }
}

const getClientHydrated = () => true;
const getServerHydrated = () => false;

export function ThemeSystemProvider({
  deployment = DEFAULT_THEME_DEPLOYMENT_CONFIG,
  isAdminEnabled = false,
  isDemoMode = false,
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

  // Admin auth always takes precedence over demo sandbox mode.
  const effectiveDemoMode = !isAdminEnabled && isDemoMode;

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminExpiresAt, setAdminExpiresAt] = useState<number | null>(null);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);

  const [editorState, dispatchEditor] = useReducer(
    themeEditorReducer,
    adminBaselineConfig,
    base => ({
      draftConfig: base,
      previewConfig: null,
      undoStack: [],
      cssResetNonce: 0,
      hasRestoredDemoDraft: false,
    })
  );
  const { draftConfig, previewConfig, undoStack, cssResetNonce, hasRestoredDemoDraft } =
    editorState;

  const [shareError, setShareError] = useState<string | null>(null);
  const [isSafeMode, setIsSafeMode] = useState(false);

  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PlaygroundTabId>('presets');
  const [upstreamCustomCss, setUpstreamCustomCss] = useState('');

  const appliedVarKeysRef = useRef<Set<string> | null>(null);
  const lastCssResetNonceRef = useRef(0);
  const pendingTabRef = useRef<PlaygroundTabId | undefined>(undefined);

  const canCustomizeTheme = isAdminAuthenticated || effectiveDemoMode;
  const themeAccessMode: ThemeAccessMode = isAdminAuthenticated
    ? 'admin'
    : effectiveDemoMode
      ? 'demo'
      : 'locked';

  // Safe mode and ?t= share links are strictly restricted to authenticated admins (disabled in demo mode).
  const effectiveSafeMode = isHydrated && isAdminAuthenticated && isSafeMode;
  const effectiveSharePreview = isHydrated && isAdminAuthenticated && previewConfig !== null;
  const effectiveShareError = isHydrated && isAdminAuthenticated ? shareError : null;
  const effectivePlaygroundOpen = canCustomizeTheme && isPlaygroundOpen;

  // Locked visitors strictly render the deployment theme; demo/admin sessions preview their session draft.
  const activeConfig = isAdminAuthenticated
    ? (previewConfig ?? draftConfig)
    : effectiveDemoMode
      ? draftConfig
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
      !canCustomizeTheme ||
      !activeConfig.customCss.enabled ||
      !activeConfig.customCss.code.trim()
    ) {
      return { valid: true, css: '', diagnostics: [] };
    }
    return compileCustomCss(activeConfig.customCss.code, {
      layer: 'km-user-css',
      protectPlayground: true,
      blockExternalUrls: effectiveDemoMode,
    });
  }, [
    canCustomizeTheme,
    effectiveDemoMode,
    activeConfig.customCss.code,
    activeConfig.customCss.enabled,
  ]);

  const activateAdminSessionState = useCallback(
    (expiresAt: number | null) => {
      setIsAdminAuthenticated(true);
      setAdminExpiresAt(expiresAt);
      const urlState = readAdminUrlState();
      setIsSafeMode(urlState.isSafeMode);
      setShareError(urlState.shareError);
      dispatchEditor({
        type: 'load_draft',
        config: loadAdminSessionDraft(adminBaselineConfig),
        previewConfig: urlState.previewConfig,
      });
    },
    [adminBaselineConfig]
  );

  const clearClientAdminState = useCallback(() => {
    setIsAdminAuthenticated(false);
    setAdminExpiresAt(null);
    setIsPlaygroundOpen(false);
    setShareError(null);
    setIsSafeMode(false);
    dispatchEditor({ type: 'clear_admin', baseline: adminBaselineConfig });
    clearAdminSessionDraft();
  }, [adminBaselineConfig]);

  // Restore Demo Sandbox sessionStorage draft after hydration to prevent SSR/client mismatch.
  useEffect(() => {
    if (!isHydrated || !effectiveDemoMode || hasRestoredDemoDraft) return;
    const restored = loadAdminSessionDraft(adminBaselineConfig);
    dispatchEditor({ type: 'load_draft', config: restored, previewConfig: null });
  }, [isHydrated, effectiveDemoMode, hasRestoredDemoDraft, adminBaselineConfig]);

  // Restore an active HttpOnly admin session cookie on mount if admin auth is enabled.
  useEffect(() => {
    if (!isHydrated || !isAdminEnabled) return;
    let cancelled = false;

    void fetch(ADMIN_API_ROUTES.session, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async res => {
        if (!res.ok) return null;
        return (await res.json()) as AdminSessionResponse;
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
    if (appliedVarKeysRef.current === null) {
      const existing = new Set<string>();
      for (let i = 0; i < root.style.length; i += 1) {
        const propName = root.style[i];
        if (
          propName.startsWith('--heroui-') ||
          propName.startsWith('--km-') ||
          propName.startsWith('--md-sys-')
        ) {
          existing.add(propName);
        }
      }
      appliedVarKeysRef.current = existing;
    }

    if (effectiveSafeMode) {
      root.setAttribute('data-km-safe-mode', 'true');
      root.removeAttribute('data-km-preset');
      root.removeAttribute('data-km-surface');
      root.removeAttribute('data-km-border');
      root.removeAttribute('data-km-density');
      root.removeAttribute('data-km-radius');
      root.removeAttribute('data-km-numeric');
      root.removeAttribute('data-km-font');
      root.removeAttribute('data-km-tracking');

      for (const key of appliedVarKeysRef.current) {
        root.style.removeProperty(key);
      }
      appliedVarKeysRef.current.clear();

      upsertStyleTag(THEME_STYLE_IDS.server, '');
      upsertStyleTag(THEME_STYLE_IDS.upstream, '');
      upsertStyleTag(THEME_STYLE_IDS.user, '');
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

    upsertStyleTag(THEME_STYLE_IDS.upstream, upstreamCssResult.valid ? upstreamCssResult.css : '');

    if (!canCustomizeTheme) {
      // Visitors strictly render server deployment CSS; never inject client-mutable CSS.
      upsertStyleTag(THEME_STYLE_IDS.server, serverCssResult.valid ? serverCssResult.css : '');
      upsertStyleTag(THEME_STYLE_IDS.user, '');
      return;
    }

    // Admin and demo sandbox sessions edit the full custom CSS draft without double-applying server CSS.
    upsertStyleTag(THEME_STYLE_IDS.server, '');
    const configSwitched = lastCssResetNonceRef.current !== cssResetNonce;
    lastCssResetNonceRef.current = cssResetNonce;

    if (!activeConfig.customCss.enabled || !activeConfig.customCss.code.trim()) {
      upsertStyleTag(THEME_STYLE_IDS.user, '');
    } else if (userCssResult.valid) {
      upsertStyleTag(THEME_STYLE_IDS.user, userCssResult.css);
    } else if (configSwitched) {
      // Clear stale stylesheet when switching to an imported/shared config whose CSS is invalid.
      upsertStyleTag(THEME_STYLE_IDS.user, '');
    }
  }, [
    isHydrated,
    canCustomizeTheme,
    effectiveSafeMode,
    compiled,
    resolvedMode,
    serverCssResult,
    upstreamCssResult,
    userCssResult,
    cssResetNonce,
    activeConfig.customCss.enabled,
    activeConfig.customCss.code,
  ]);

  // Persist admin or demo sandbox preview draft only to sessionStorage (cleared on tab close or lock).
  useEffect(() => {
    if (!isHydrated || !canCustomizeTheme || effectiveSharePreview || effectiveSafeMode) {
      return;
    }
    if (effectiveDemoMode && !hasRestoredDemoDraft) {
      return;
    }
    try {
      window.sessionStorage.setItem(THEME_ADMIN_DRAFT_SESSION_KEY, JSON.stringify(draftConfig));
    } catch {
      // Ignore storage quota errors in restricted browsing contexts.
    }
  }, [
    isHydrated,
    canCustomizeTheme,
    effectiveDemoMode,
    hasRestoredDemoDraft,
    effectiveSharePreview,
    effectiveSafeMode,
    draftConfig,
  ]);

  const mutateConfig = useCallback(
    (updater: (prev: ThemeConfig) => ThemeConfig, options?: { resetInvalidCss?: boolean }) => {
      if (!canCustomizeTheme) return;
      dispatchEditor({
        type: 'mutate',
        isSharePreview: effectiveSharePreview,
        updater,
        resetInvalidCss: options?.resetInvalidCss,
      });
    },
    [canCustomizeTheme, effectiveSharePreview]
  );

  useEffect(() => {
    if (!canCustomizeTheme) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.altKey &&
        event.shiftKey &&
        (event.code === 'KeyR' || event.key.toLowerCase() === 'r')
      ) {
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
  }, [canCustomizeTheme, mutateConfig]);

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
        const res = await fetch(ADMIN_API_ROUTES.login, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });

        const data = (await res.json().catch(() => ({}))) as Partial<AdminLoginResponse>;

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
      await fetch(ADMIN_API_ROUTES.logout, {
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
      if (!isAdminEnabled && !effectiveDemoMode) return;
      if (!canCustomizeTheme) {
        pendingTabRef.current = tab;
        setIsUnlockModalOpen(true);
        return;
      }
      if (tab) {
        setActiveTab(tab);
      }
      setIsPlaygroundOpen(true);
    },
    [isAdminEnabled, effectiveDemoMode, canCustomizeTheme]
  );

  const closePlayground = useCallback(() => setIsPlaygroundOpen(false), []);

  const togglePlayground = useCallback(() => {
    if (!isAdminEnabled && !effectiveDemoMode) return;
    if (!canCustomizeTheme) {
      setIsUnlockModalOpen(true);
      return;
    }
    setIsPlaygroundOpen(prev => !prev);
  }, [isAdminEnabled, effectiveDemoMode, canCustomizeTheme]);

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
        overrides: prev.preset === 'md3' ? prev.overrides : {},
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
      mutateConfig(() => parse(themeConfigSchema, next), { resetInvalidCss: true });
    },
    [mutateConfig]
  );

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

  const resetToDefault = useCallback(() => {
    if (!canCustomizeTheme) return;
    dispatchEditor({
      type: 'reset_default',
      baseline: adminBaselineConfig,
      isSharePreview: effectiveSharePreview,
    });
    if (effectiveSharePreview) {
      setShareError(null);
      stripUrlParams([THEME_QUERY_PARAMS.share]);
    }
    clearAdminSessionDraft();
  }, [canCustomizeTheme, adminBaselineConfig, effectiveSharePreview, stripUrlParams]);

  const undo = useCallback(() => {
    if (!canCustomizeTheme) return;
    dispatchEditor({ type: 'undo', isSharePreview: effectiveSharePreview });
  }, [canCustomizeTheme, effectiveSharePreview]);

  const applySharePreview = useCallback(() => {
    if (!isAdminAuthenticated || !previewConfig) return;
    dispatchEditor({ type: 'apply_share_preview' });
    stripUrlParams([THEME_QUERY_PARAMS.share]);
  }, [isAdminAuthenticated, previewConfig, stripUrlParams]);

  const exitSharePreview = useCallback(() => {
    if (!isAdminAuthenticated) return;
    dispatchEditor({ type: 'exit_share_preview' });
    setShareError(null);
    stripUrlParams([THEME_QUERY_PARAMS.share]);
  }, [isAdminAuthenticated, stripUrlParams]);

  const exitSafeMode = useCallback(() => {
    if (!isAdminAuthenticated) return;
    setIsSafeMode(false);
    stripUrlParams([THEME_QUERY_PARAMS.safe, THEME_QUERY_PARAMS.theme]);
  }, [isAdminAuthenticated, stripUrlParams]);

  const clearCustomCssAndExitSafeMode = useCallback(() => {
    if (!isAdminAuthenticated) return;
    dispatchEditor({ type: 'clear_custom_css_safe_mode' });
    setIsSafeMode(false);
    stripUrlParams([THEME_QUERY_PARAMS.safe, THEME_QUERY_PARAMS.theme]);
  }, [isAdminAuthenticated, stripUrlParams]);

  const contextValue = useMemo<ThemeSystemContextValue>(
    () => ({
      config: activeConfig,
      deployment,
      resolvedMode,
      compiled,
      isAdminEnabled,
      isAdminAuthenticated,
      isDemoMode: effectiveDemoMode,
      canCustomizeTheme,
      themeAccessMode,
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
      canUndo: canCustomizeTheme && undoStack.length > 0,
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
      effectiveDemoMode,
      canCustomizeTheme,
      themeAccessMode,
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
