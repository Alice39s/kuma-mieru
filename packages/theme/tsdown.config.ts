import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    hero: 'hero.ts',
    palette: 'palette.ts',
  },
  format: ['esm'],
  platform: 'neutral',
  target: 'es2022',
  tsconfig: './tsconfig.build.json',
  dts: true,
  clean: true,
  sourcemap: true,
  fixedExtension: false,
  deps: {
    alwaysBundle: ['@material/material-color-utilities'],
    onlyBundle: ['@material/material-color-utilities'],
  },
  publint: true,
});
