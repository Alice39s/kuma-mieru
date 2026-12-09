import {
  type CompiledTheme,
  type ThemeDeploymentConfig,
  createDefaultThemeConfig,
} from '@/types/theme';
import { compileTheme } from './compiler';
import { compileCustomCss } from './custom-css';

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
}

export function createThemeBootSnapshot(
  light: CompiledTheme,
  dark: CompiledTheme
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
  };
}

/**
 * Generates an inline blocking boot script that runs before first paint to
 * eliminate deployment theme and custom CSS FOUC.
 * Only reads the visitor's light/dark color-mode preference and never applies
 * client-mutable theme overrides before authentication.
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
    serverCss: serverCssResult.valid ? serverCssResult.css : '',
    snapshot: createThemeBootSnapshot(defaultLight, defaultDark),
  }).replace(/</g, '\\u003c');

  return `(function(){try{var p=${payload};var root=document.documentElement;var isDark=root.classList.contains('dark');if(!isDark&&!root.classList.contains('light')){var storedMode=window.localStorage.getItem('theme');isDark=storedMode==='dark'||((!storedMode||storedMode==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);}var active=isDark?p.snapshot.dark:p.snapshot.light;if(active&&active.attributes){Object.keys(active.attributes).forEach(function(k){root.setAttribute(k,active.attributes[k]);});}if(active&&active.variables){Object.keys(active.variables).forEach(function(k){root.style.setProperty(k,active.variables[k]);});}root.style.colorScheme=isDark?'dark':'light';if(p.serverCss){var s=document.getElementById('km-server-custom-css')||document.createElement('style');s.id='km-server-custom-css';s.textContent=p.serverCss;if(!s.parentNode){document.head.appendChild(s);}}}catch(_e){}})();`;
}
