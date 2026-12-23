import assert from 'node:assert/strict';

const packageName = process.argv[2];

if (packageName === '@kuma-mieru/core') {
  const core = await import('@kuma-mieru/core');
  const parsed = core.parseStatusPageUrl('https://status.example.com/status/default');
  assert.equal(parsed.baseUrl, 'https://status.example.com');
  assert.equal(parsed.pageId, 'default');

  const counts = core.calculateMonitorStatusCounts(
    [
      {
        id: 1,
        name: 'Core',
        weight: 1,
        monitorList: [{ id: 10, name: 'API', sendUrl: 0, type: 'http' }],
      },
    ],
    { 10: [{ status: 1, time: '2026-01-01 00:00:00', msg: 'ok', ping: 12 }] }
  );
  assert.equal(core.getSystemStatus(counts), 'up');
  assert.equal(typeof core.createKumaClient, 'function');
  console.log('smoke ok: @kuma-mieru/core');
} else if (packageName === '@kuma-mieru/theme') {
  const theme = await import('@kuma-mieru/theme');
  const config = theme.createDefaultThemeConfig({ defaultPreset: 'md3', md3Seed: '#006a6a' });
  const compiled = theme.compileTheme(config, 'dark');
  assert.equal(compiled.preset, 'md3');
  assert.ok(compiled.variables['--md-sys-color-primary']);

  const safeCss = theme.compileCustomCss('.km-monitor-card { border-radius: 14px; }', {
    layer: 'km-user-css',
    protectPlayground: true,
    blockExternalUrls: true,
  });
  assert.equal(safeCss.valid, true);

  const blocked = theme.compileCustomCss('@import url("https://evil.example/a.css");', {
    layer: 'km-user-css',
    protectPlayground: true,
    blockExternalUrls: true,
  });
  assert.equal(blocked.valid, false);
  assert.equal(
    theme.parseGistId('https://gist.github.com/Alice39s/0123456789abcdef0123456789abcdef'),
    '0123456789abcdef0123456789abcdef'
  );
  console.log('smoke ok: @kuma-mieru/theme');
} else {
  throw new Error(`Unsupported smoke target package: ${packageName ?? '(missing)'}`);
}
