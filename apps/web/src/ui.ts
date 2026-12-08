import { MESSAGES } from './i18n';
import { escapeHtml } from './security';
import type { PageConfig, RuntimeConfig } from './types';

export const APP_CSS = `:root{--bg:#f8fafc;--card:#ffffff;--border:#e2e8f0;--fg:#0f172a;--muted:#64748b;--ok:#16a34a;--ok-bg:#dcfce7;--warn:#d97706;--warn-bg:#fef3c7;--err:#dc2626;--err-bg:#fee2e2;--maint:#2563eb;--maint-bg:#dbeafe;--accent:#2563eb;--radius:14px}
.dark{--bg:#09090b;--card:#18181b;--border:#27272a;--fg:#f4f4f5;--muted:#a1a1aa;--ok:#22c55e;--ok-bg:#052e16;--warn:#f59e0b;--warn-bg:#451a03;--err:#ef4444;--err-bg:#450a0a;--maint:#3b82f6;--maint-bg:#172554;--accent:#3b82f6}
*{box-sizing:border-box}
body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--fg);line-height:1.5;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}
.wrap{max-width:1280px;margin:0 auto;padding:16px 20px 48px}
header{position:sticky;top:0;z-index:20;backdrop-filter:blur(12px);background:color-mix(in srgb,var(--bg) 82%,transparent);border-bottom:1px solid var(--border)}
.nav{max-width:1280px;margin:0 auto;padding:12px 20px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:18px}
.brand img{width:28px;height:28px;border-radius:8px;object-fit:contain}
.controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.btn,select,input{font:inherit;font-size:13px;border:1px solid var(--border);background:var(--card);color:var(--fg);border-radius:10px;padding:6px 11px;cursor:pointer;transition:border-color .15s}
input{cursor:text;min-width:200px}
.btn:hover,select:hover,input:focus{border-color:var(--accent);outline:none}
.btn.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.tabs{display:flex;gap:8px;margin:16px 0 8px;flex-wrap:wrap}
.banner{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-radius:var(--radius);border:1px solid var(--border);background:var(--card);margin:16px 0;flex-wrap:wrap}
.banner.ok{border-color:var(--ok);background:var(--ok-bg)}
.banner.warn{border-color:var(--warn);background:var(--warn-bg)}
.banner.err{border-color:var(--err);background:var(--err-bg)}
.banner.maint{border-color:var(--maint);background:var(--maint-bg)}
.banner-title{font-weight:700;font-size:16px;display:flex;align-items:center;gap:8px}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block}
.dot.ok{background:var(--ok)}.dot.err{background:var(--err)}.dot.warn{background:var(--warn)}.dot.maint{background:var(--maint)}
.notice{padding:14px 18px;border-radius:var(--radius);border:1px solid var(--border);background:var(--card);margin-bottom:12px}
.notice h3{margin:0 0 6px;font-size:15px}
.km-code{background:var(--bg);padding:10px 12px;border-radius:8px;overflow:auto;font-size:12px;border:1px solid var(--border)}
.km-inline-code{background:var(--bg);padding:2px 5px;border-radius:5px;font-size:12px}
.toolbar{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:12px 0 18px}
.filter-group{display:flex;gap:6px;flex-wrap:wrap}
.group-title{font-size:16px;font-weight:700;margin:22px 0 12px;display:flex;align-items:center;gap:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px}
.grid.lite{grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:16px;display:flex;flex-direction:column;gap:10px}
.card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.card-name{font-weight:600;font-size:15px;display:flex;align-items:center;gap:8px;min-width:0}
.card-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;white-space:nowrap}
.badge.ok{background:var(--ok-bg);color:var(--ok)}
.badge.err{background:var(--err-bg);color:var(--err)}
.badge.warn{background:var(--warn-bg);color:var(--warn)}
.badge.maint{background:var(--maint-bg);color:var(--maint)}
.tags{display:flex;gap:6px;flex-wrap:wrap}
.tag{font-size:11px;padding:2px 7px;border-radius:6px;background:var(--bg);border:1px solid var(--border);color:var(--muted)}
.bars{display:flex;gap:2px;height:24px;align-items:stretch}
.bar{flex:1;border-radius:3px;min-width:3px;opacity:.92;transition:transform .12s}
.bar:hover{transform:scaleY(1.18);opacity:1}
.bar.s1{background:var(--ok)}.bar.s0{background:var(--err)}.bar.s2{background:var(--warn)}.bar.s3{background:var(--maint)}
.meta-row{display:flex;justify-content:space-between;font-size:12px;color:var(--muted);gap:8px;flex-wrap:wrap}
.chart-wrap{position:relative;width:100%;height:110px}
.chart-wrap svg{width:100%;height:100%;display:block;overflow:visible}
.chart-tabs{display:flex;gap:4px;justify-content:flex-end}
.chart-tabs button{font-size:11px;padding:2px 7px;border-radius:6px;border:1px solid var(--border);background:transparent;color:var(--muted);cursor:pointer}
.chart-tabs button.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.tip{position:absolute;pointer-events:none;background:var(--fg);color:var(--bg);font-size:11px;padding:4px 8px;border-radius:6px;white-space:nowrap;opacity:0;transition:opacity .1s;transform:translate(-50%,-115%)}
footer{margin-top:36px;padding-top:16px;border-top:1px solid var(--border);font-size:12px;color:var(--muted);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}
@media(max-width:640px){.grid,.grid.lite{grid-template-columns:1fr}input{min-width:140px;flex:1}}`;

export const APP_JS = `(() => {
  const I18N = ${JSON.stringify(MESSAGES)};
  const root = document.documentElement;
  const pageId = root.dataset.pageId || 'demo';
  const state = {
    locale: localStorage.getItem('km-locale') || (navigator.language.startsWith('zh') ? 'zh-CN' : 'en-US'),
    theme: localStorage.getItem('km-theme') || 'system',
    lite: localStorage.getItem('view-preference') === 'lite',
    filter: 'all',
    query: '',
    range: 50,
    countdown: 60,
    config: null,
    monitor: null,
  };
  if (!I18N[state.locale]) state.locale = 'en-US';
  const t = k => (I18N[state.locale] || I18N['en-US'])[k] || k;

  function applyTheme() {
    const dark = state.theme === 'dark' || (state.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', dark);
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = dark ? 'Light' : 'Dark';
  }
  applyTheme();

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function statusClass(s) { return s === 1 ? 'ok' : s === 0 ? 'err' : s === 3 ? 'maint' : 'warn'; }
  function statusLabel(s) { return s === 1 ? t('statusUp') : s === 0 ? t('statusDown') : s === 3 ? t('statusMaint') : t('statusPending'); }

  function buildChartSvg(hbs, range) {
    const pts = (hbs || []).slice(-range).filter(h => typeof h.ping === 'number' && !Number.isNaN(h.ping));
    if (pts.length < 2) return '<div class="meta-row">' + esc(t('noData')) + '</div>';
    const w = 320, h = 96, pad = 6;
    const pings = pts.map(p => p.ping);
    const min = Math.max(0, Math.min(...pings) * 0.9);
    const max = Math.max(min + 1, Math.max(...pings) * 1.1);
    const coords = pts.map((p, i) => {
      const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
      const y = h - pad - ((p.ping - min) / (max - min)) * (h - pad * 2);
      return [x, y, p.ping, p.time];
    });
    const line = coords.map((c, i) => (i === 0 ? 'M' : 'L') + c[0].toFixed(1) + ',' + c[1].toFixed(1)).join(' ');
    const area = line + ' L' + coords[coords.length - 1][0].toFixed(1) + ',' + (h - pad) + ' L' + coords[0][0].toFixed(1) + ',' + (h - pad) + ' Z';
    const gid = 'g' + Math.random().toString(36).slice(2, 8);
    const hitPoints = coords.map(c =>
      '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="4" fill="transparent" data-ping="' + c[2] + '" data-time="' + esc(c[3]) + '"/>'
    ).join('');
    return '<div class="chart-wrap"><svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--ok)" stop-opacity="0.35"/><stop offset="100%" stop-color="var(--ok)" stop-opacity="0.02"/></linearGradient></defs>' +
      '<path d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path d="' + line + '" fill="none" stroke="var(--ok)" stroke-width="2" vector-effect="non-scaling-stroke"/>' +
      hitPoints + '</svg><div class="tip"></div></div>';
  }

  function render() {
    const app = document.getElementById('app');
    if (!app || !state.monitor) return;
    const cfg = state.config || {};
    const groups = state.monitor.monitorGroups || [];
    const hbMap = (state.monitor.data && state.monitor.data.heartbeatList) || {};
    const upMap = (state.monitor.data && state.monitor.data.uptimeList) || {};

    let total = 0, up = 0, down = 0, maint = 0;
    for (const g of groups) {
      for (const m of g.monitorList || []) {
        total++;
        const list = hbMap[String(m.id)] || [];
        const last = list[list.length - 1];
        if (!last || last.status === 1) up++;
        else if (last.status === 0) down++;
        else if (last.status === 3) maint++;
      }
    }
    const bannerCls = down === 0 && maint === 0 ? 'ok' : down === total && total > 0 ? 'err' : maint > 0 && down === 0 ? 'maint' : 'warn';
    const bannerTxt = bannerCls === 'ok' ? t('allOk') : bannerCls === 'err' ? t('allDown') : bannerCls === 'maint' ? t('underMaintenance') : t('partialDown');

    let tabsHtml = '';
    if (Array.isArray(cfg.pageTabs) && cfg.pageTabs.length > 1) {
      tabsHtml = '<div class="tabs">' + cfg.pageTabs.map(tab =>
        '<a class="btn' + (tab.id === pageId ? ' active' : '') + '" href="/' + encodeURIComponent(tab.id) + '">' + esc(tab.title) + '</a>'
      ).join('') + '</div>';
    }

    let noticesHtml = '';
    for (const m of (cfg.maintenanceList || []).filter(x => x.active && (x.status === 'under-maintenance' || x.status === 'scheduled'))) {
      noticesHtml += '<div class="notice"><h3>' + esc(t('maintenance')) + ': ' + esc(m.title) + '</h3><div>' + (m.descriptionHtml || esc(m.description)) + '</div></div>';
    }
    for (const inc of (cfg.incidents || [])) {
      noticesHtml += '<div class="notice"><h3>' + esc(inc.title) + '</h3><div>' + (inc.contentHtml || esc(inc.content)) + '</div></div>';
    }

    const q = state.query.trim().toLowerCase();
    let groupsHtml = '';
    let matched = 0;
    for (const g of groups) {
      const list = (g.monitorList || []).filter(m => {
        const hbs = hbMap[String(m.id)] || [];
        const last = hbs[hbs.length - 1];
        const st = last ? last.status : 1;
        if (state.filter === 'up' && st !== 1) return false;
        if (state.filter === 'down' && st !== 0) return false;
        if (state.filter === 'maint' && st !== 3) return false;
        if (!q) return true;
        return m.name.toLowerCase().includes(q) || g.name.toLowerCase().includes(q) ||
          (m.tags || []).some(tg => (tg.name + ' ' + tg.value).toLowerCase().includes(q));
      });
      if (!list.length) continue;
      matched += list.length;
      groupsHtml += '<h2 class="group-title">' + esc(g.name) + '</h2><div class="grid' + (state.lite ? ' lite' : '') + '">' +
        list.map(m => {
          const hbs = hbMap[String(m.id)] || [];
          const last = hbs[hbs.length - 1];
          const st = last ? last.status : 1;
          const upVal = upMap[m.id + '_24'];
          const upPct = typeof upVal === 'number' ? (upVal * 100).toFixed(2) + '%' : '-';
          const pings = hbs.map(x => x.ping).filter(p => typeof p === 'number' && p > 0);
          const avgPing = pings.length ? Math.round(pings.reduce((a, b) => a + b, 0) / pings.length) + 'ms' : '-';
          const curPing = last && typeof last.ping === 'number' ? Math.round(last.ping) + 'ms' : '-';
          const bars = hbs.slice(-45).map(b =>
            '<span class="bar s' + b.status + '" title="' + esc(b.time) + ' | ' + (b.ping ?? '-') + 'ms"></span>'
          ).join('');
          const tags = (m.tags || []).map(tg => '<span class="tag">' + esc(tg.name + (tg.value ? ': ' + tg.value : '')) + '</span>').join('');
          const chart = state.lite ? '' : buildChartSvg(hbs, state.range);
          return '<article class="card"><div class="card-head"><div class="card-name"><span class="dot ' + statusClass(st) + '"></span><span>' + esc(m.name) + '</span></div>' +
            '<span class="badge ' + statusClass(st) + '">' + esc(statusLabel(st)) + '</span></div>' +
            (tags ? '<div class="tags">' + tags + '</div>' : '') +
            '<div class="bars">' + bars + '</div>' +
            '<div class="meta-row"><span>' + esc(t('uptime24h')) + ': <b>' + upPct + '</b></span><span>' + esc(t('avgLatency')) + ': <b>' + avgPing + '</b></span><span>' + esc(t('latestPing')) + ': <b>' + curPing + '</b></span></div>' +
            chart + '</article>';
        }).join('') + '</div>';
    }

    if (!matched) {
      groupsHtml = '<div class="notice">' + esc(t('noMatches')) + ' <button class="btn" id="clearBtn">' + esc(t('clearFilter')) + '</button></div>';
    }

    app.innerHTML = tabsHtml +
      '<section class="banner ' + bannerCls + '"><div class="banner-title"><span class="dot ' + bannerCls + '"></span>' + esc(bannerTxt) + '</div>' +
      '<div class="meta-row"><span>' + up + '/' + total + '</span><span id="cdText">' + state.countdown + ' ' + esc(t('refreshIn')) + '</span><button class="btn" id="refreshBtn">' + esc(t('refreshNow')) + '</button></div></section>' +
      noticesHtml +
      '<div class="toolbar"><input id="searchInput" type="search" value="' + esc(state.query) + '" placeholder="' + esc(t('searchPlaceholder')) + '"/>' +
      '<div class="filter-group">' +
      ['all','up','down','maint'].map(f => '<button class="btn' + (state.filter === f ? ' active' : '') + '" data-filter="' + f + '">' + esc(t('filter' + f[0].toUpperCase() + f.slice(1))) + '</button>').join('') +
      '<button class="btn" id="viewBtn">' + esc(state.lite ? t('fullView') : t('liteView')) + '</button>' +
      '<div class="chart-tabs">' + [10,25,50,100].map(r => '<button class="' + (state.range === r ? 'active' : '') + '" data-range="' + r + '">' + r + esc(t('points')) + '</button>').join('') + '</div>' +
      '</div></div>' + groupsHtml;

    const si = document.getElementById('searchInput');
    if (si) si.addEventListener('input', e => { state.query = e.target.value; render(); });
    app.querySelectorAll('[data-filter]').forEach(el => el.addEventListener('click', () => { state.filter = el.dataset.filter; render(); }));
    app.querySelectorAll('[data-range]').forEach(el => el.addEventListener('click', () => { state.range = Number(el.dataset.range); render(); }));
    const vb = document.getElementById('viewBtn');
    if (vb) vb.addEventListener('click', () => { state.lite = !state.lite; localStorage.setItem('view-preference', state.lite ? 'lite' : 'full'); render(); });
    const rb = document.getElementById('refreshBtn');
    if (rb) rb.addEventListener('click', () => loadData());
    const cb = document.getElementById('clearBtn');
    if (cb) cb.addEventListener('click', () => { state.query = ''; state.filter = 'all'; render(); });
    app.querySelectorAll('.chart-wrap').forEach(wrap => {
      const tip = wrap.querySelector('.tip');
      wrap.querySelectorAll('circle').forEach(c => {
        c.addEventListener('mouseenter', () => {
          tip.textContent = c.dataset.ping + 'ms · ' + new Date(c.dataset.time).toLocaleTimeString();
          tip.style.left = (c.cx.baseVal.value / 320 * 100) + '%';
          tip.style.top = (c.cy.baseVal.value / 96 * 100) + '%';
          tip.style.opacity = '1';
        });
        c.addEventListener('mouseleave', () => { tip.style.opacity = '0'; });
      });
    });
  }

  async function loadData() {
    state.countdown = 60;
    const q = '?pageId=' + encodeURIComponent(pageId);
    const [cRes, mRes] = await Promise.all([fetch('/api/config' + q), fetch('/api/monitor' + q)]);
    state.config = await cRes.json();
    state.monitor = await mRes.json();
    if (state.config && state.config.config && state.config.config.title) {
      document.title = state.config.config.title;
      const bt = document.getElementById('brandTitle');
      if (bt) bt.textContent = state.config.config.title;
    }
    render();
  }

  document.getElementById('themeBtn')?.addEventListener('click', () => {
    state.theme = root.classList.contains('dark') ? 'light' : 'dark';
    localStorage.setItem('km-theme', state.theme);
    applyTheme();
  });
  const locSel = document.getElementById('localeSelect');
  if (locSel) {
    locSel.value = state.locale;
    locSel.addEventListener('change', e => {
      state.locale = e.target.value;
      localStorage.setItem('km-locale', state.locale);
      render();
    });
  }

  setInterval(() => {
    state.countdown--;
    const cd = document.getElementById('cdText');
    if (cd) cd.textContent = state.countdown + ' ' + t('refreshIn');
    if (state.countdown <= 0) void loadData();
  }, 1000);

  void loadData();
})();`;

export function renderHtmlShell(page: PageConfig, runtime: RuntimeConfig): string {
  const title = escapeHtml(page.siteMeta.title);
  const desc = escapeHtml(page.siteMeta.description);
  const pid = escapeHtml(page.pageId);
  const editLink = page.isEditThisPage
    ? `<a class="btn" href="/api/manage-status-page?pageId=${encodeURIComponent(page.pageId)}" target="_blank" rel="noopener">Manage</a>`
    : '';
  const starLink = page.isShowStarButton
    ? '<a class="btn" href="https://github.com/Alice39s/kuma-mieru" target="_blank" rel="noopener">GitHub</a>'
    : '';
  return `<!doctype html>
<html lang="zh-CN" data-page-id="${pid}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title>
<meta name="description" content="${desc}"/>
<link rel="icon" href="/api/icon?pageId=${encodeURIComponent(page.pageId)}"/>
<link rel="stylesheet" href="/assets/app.css"/>
</head>
<body>
<header>
  <div class="nav">
    <a class="brand" href="/">
      <img src="/api/icon?pageId=${encodeURIComponent(page.pageId)}" alt="icon"/>
      <span id="brandTitle">${title}</span>
    </a>
    <div class="controls">
      <select id="localeSelect" aria-label="Language">
        <option value="zh-CN">简体中文</option>
        <option value="zh-TW">繁體中文</option>
        <option value="en-US">English</option>
        <option value="ja-JP">日本語</option>
      </select>
      <button class="btn" id="themeBtn" type="button">Theme</button>
      ${editLink}
      ${starLink}
    </div>
  </div>
</header>
<main class="wrap" id="app" data-pages="${runtime.pageIds.length}">Loading...</main>
<footer class="wrap">
  <span>Powered by Kuma Mieru Core</span>
  <span>Uptime Kuma Status Dashboard</span>
</footer>
<script defer src="/assets/app.js"></script>
</body>
</html>`;
}
