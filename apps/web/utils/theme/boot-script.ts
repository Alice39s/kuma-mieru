import {
  type CompiledTheme,
  THEME_BOOT_CACHE_KEY,
  type ThemeDeploymentConfig,
  createDefaultThemeConfig,
} from '@/types/theme';
import { compileTheme } from './compiler';
import { compileCustomCss } from './custom-css';
import { SAFE_MODE_QUERY_PARAM } from './share';

export interface ThemeBootSnapshot {
  light: {
    variables: Record<string, string>;
    attributes: CompiledTheme['attributes'];
    themeColor: string;
  };
  dark: {
    variables: Record<string, string>;
    attributes: CompiledTheme['attributes'];
    themeColor: string;
  };
  userCss: string;
}

export function createThemeBootSnapshot(
  light: CompiledTheme,
  dark: CompiledTheme,
  userCss: string
): ThemeBootSnapshot {
  return {
    light: {
      variables: light.variables,
      attributes: light.attributes,
      themeColor: light.themeColor,
    },
    dark: {
      variables: dark.variables,
      attributes: dark.attributes,
      themeColor: dark.themeColor,
    },
    userCss,
  };
}

/**
 * Generates an inline blocking boot script that runs before first paint to
 * eliminate theme and custom CSS FOUC. Respects `?safe=1` to bypass all custom styles.
 */
export function buildThemeBootScript(deployment: ThemeDeploymentConfig): string {
  const defaultConfig = createDefaultThemeConfig(deployment);
  const defaultLight = compileTheme(defaultConfig, 'light');
  const defaultDark = compileTheme(defaultConfig, 'dark');
  const serverCssResult = compileCustomCss(deployment.customCss, {
    layer: 'km-server-css',
    protectPlayground: true,
  });

  const payload = JSON.stringify({
    storageKey: THEME_BOOT_CACHE_KEY,
    safeParam: SAFE_MODE_QUERY_PARAM,
    serverCss: serverCssResult.valid ? serverCssResult.css : '',
    fallback: createThemeBootSnapshot(defaultLight, defaultDark, ''),
  }).replace(/</g, '\\u003c');

  return `(function(){try{var p=${payload};var params=new URLSearchParams(window.location.search);if(params.get(p.safeParam)==='1'||params.get('theme')==='safe'){document.documentElement.setAttribute('data-km-safe-mode','true');return;}var raw=window.localStorage.getItem(p.storageKey);var snap=p.fallback;if(raw){var parsed=JSON.parse(raw);if(parsed&&parsed.light&&parsed.dark){snap=parsed;}}var root=document.documentElement;var isDark=root.classList.contains('dark');if(!isDark&&!root.classList.contains('light')){var storedMode=window.localStorage.getItem('theme');isDark=storedMode==='dark'||((!storedMode||storedMode==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);}var active=isDark?snap.dark:snap.light;if(active&&active.attributes){Object.keys(active.attributes).forEach(function(k){root.setAttribute(k,active.attributes[k]);});}if(active&&active.variables){Object.keys(active.variables).forEach(function(k){root.style.setProperty(k,active.variables[k]);});}root.style.colorScheme=isDark?'dark':'light';if(p.serverCss){var s=document.getElementById('km-server-custom-css')||document.createElement('style');s.id='km-server-custom-css';s.textContent=p.serverCss;if(!s.parentNode){document.head.appendChild(s);}}if(snap.userCss){var u=document.getElementById('km-user-custom-css')||document.createElement('style');u.id='km-user-custom-css';u.textContent=snap.userCss;if(!u.parentNode){document.head.appendChild(u);}}}catch(_e){}})();`;
}
