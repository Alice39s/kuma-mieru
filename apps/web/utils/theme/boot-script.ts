import { THEME_STYLE_IDS } from '@/constants/theme';
import type { CompiledTheme, ThemeBootSnapshot, ThemeDeploymentConfig } from '@/types/theme';
import { compileTheme } from './compiler';
import { compileCustomCss } from './custom-css';
import { createDefaultThemeConfig } from './defaults';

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
    serverStyleId: THEME_STYLE_IDS.server,
    serverCss: serverCssResult.valid ? serverCssResult.css : '',
    snapshot: createThemeBootSnapshot(defaultLight, defaultDark),
  }).replace(/</g, '\\u003c');

  return `(function(){try{var p=${payload};var root=document.documentElement;var isDark=root.classList.contains('dark');if(!isDark&&!root.classList.contains('light')){var storedMode=null;try{storedMode=window.localStorage.getItem('theme');}catch(_ls){}isDark=storedMode==='dark'||((!storedMode||storedMode==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);}var active=isDark?p.snapshot.dark:p.snapshot.light;if(active&&active.attributes){Object.keys(active.attributes).forEach(function(k){root.setAttribute(k,active.attributes[k]);});}if(active&&active.variables){Object.keys(active.variables).forEach(function(k){root.style.setProperty(k,active.variables[k]);});}if(active&&active.themeColor){var m=document.querySelector('meta[name="theme-color"][data-km-dynamic]');if(!m){m=document.createElement('meta');m.name='theme-color';m.setAttribute('data-km-dynamic','true');document.head.prepend(m);}m.content=active.themeColor;}root.style.colorScheme=isDark?'dark':'light';if(p.serverCss){var s=document.getElementById(p.serverStyleId)||document.createElement('style');s.id=p.serverStyleId;s.textContent=p.serverCss;if(!s.parentNode){document.head.appendChild(s);}}}catch(_e){}})();`;
}
