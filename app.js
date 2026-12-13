(() => {
  'use strict';

  /* ============================================================================
   * Media Hub (jubilant-memory) — DownByIt Add-On Extension
   * - Fast video search (ytInitialData via native OkHttp bridge)
   * - Universal link inspector & multi-platform stream grabber
   * - Batch link queue & live active downloads strip
   * ============================================================================ */

  const KEYS = {
    RECENTS: 'jm_recent_queries_v1',
    RESULTS: 'jm_last_results_v1',
    QUERY: 'jm_last_query_v1'
  };

  const QUICK_TOPICS = [
    '4K HDR 60fps',
    '8K Nature',
    'Tech Reviews',
    'Lo-Fi Focus',
    'Podcasts',
    'Game Trailers',
    'Live Concerts'
  ];

  const PLATFORMS = [
    { name: 'YouTube & Shorts', desc: 'Up to 8K HDR · Audio M4A/MP3' },
    { name: 'Instagram & Reels', desc: 'Posts, Stories & Reels' },
    { name: 'Reddit & TikTok', desc: 'Auto video + audio mux' },
    { name: 'X / Vimeo / Twitch', desc: 'Clips, VODs & Streams' },
    { name: 'HLS (.m3u8) / DASH', desc: 'Adaptive multi-bitrate' },
    { name: 'Direct 32-Thread', desc: 'ZIP, ISO, APK, PDF & MP4' }
  ];

  const ICONS = {
    search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66l.1-.16L13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15L11 21z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg>',
    paste: '<svg viewBox="0 0 24 24"><path d="M19 2h-4.18C14.4.84 13.3 0 12 0c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z"/></svg>'
  };

  function loadJson(k, fb) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (_) { return fb; }
  }
  function saveJson(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  }

  const state = {
    route: window.location.hash || '#/search',
    query: loadJson(KEYS.QUERY, '') || '',
    searching: false,
    error: null,
    results: loadJson(KEYS.RESULTS, []),
    recents: loadJson(KEYS.RECENTS, []),
    grabUrl: '',
    batchText: '',
    downloads: [],
    downloadsSig: ''
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (window.DownByIt && window.DownByIt.showToast) window.DownByIt.showToast(msg);
  }

  function formatSpeed(bps) {
    const n = Number(bps) || 0;
    if (n <= 0) return '';
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB/s`;
    return `${Math.round(n / 1024)} KB/s`;
  }

  function syncNav() {
    const canBack = Boolean(state.route.startsWith('#/search') && (state.query || state.results.length));
    if (window.DownByIt && window.DownByIt.updateNavState) {
      window.DownByIt.updateNavState(state.route, canBack);
    }
  }

  /* ===================== VIDEO SEARCH PARSER =============================== */

  function extractYtInitialData(html) {
    const markers = ['var ytInitialData = ', 'window["ytInitialData"] = '];
    for (const marker of markers) {
      const start = html.indexOf(marker);
      if (start < 0) continue;
      let i = start + marker.length;
      while (i < html.length && html[i] !== '{') i++;
      if (i >= html.length) continue;
      let depth = 0; let inStr = false; let escape = false;
      for (let j = i; j < html.length; j++) {
        const ch = html[j];
        if (inStr) {
          if (escape) escape = false;
          else if (ch === '\\') escape = true;
          else if (ch === '"') inStr = false;
        } else {
          if (ch === '"') inStr = true;
          else if (ch === '{') depth++;
          else if (ch === '}') {
            depth--;
            if (depth === 0) return html.slice(i, j + 1);
          }
        }
      }
    }
    return null;
  }

  function readRunsText(obj) {
    if (!obj) return '';
    if (obj.simpleText) return String(obj.simpleText).trim();
    if (Array.isArray(obj.runs)) return obj.runs.map(r => r && r.text ? r.text : '').join('').trim();
    return '';
  }

  function collectVideos(node, out, seen, limit = 24) {
    if (!node || out.length >= limit) return;
    if (Array.isArray(node)) {
      for (const el of node) {
        if (out.length >= limit) break;
        collectVideos(el, out, seen, limit);
      }
      return;
    }
    if (typeof node !== 'object') return;
    if (node.videoRenderer && node.videoRenderer.videoId) {
      const vr = node.videoRenderer;
      const vid = String(vr.videoId);
      if (!seen.has(vid)) {
        seen.add(vid);
        const title = readRunsText(vr.title);
        if (title) {
          const thumbs = vr.thumbnail && Array.isArray(vr.thumbnail.thumbnails) ? vr.thumbnail.thumbnails : [];
          const bestThumb = (thumbs[thumbs.length - 1] && thumbs[thumbs.length - 1].url) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          out.push({
            id: vid,
            url: `https://www.youtube.com/watch?v=${vid}`,
            title,
            channel: readRunsText(vr.ownerText) || readRunsText(vr.longBylineText) || 'Video',
            duration: readRunsText(vr.lengthText),
            views: readRunsText(vr.shortViewCountText),
            thumb: bestThumb
          });
        }
      }
      return;
    }
    for (const k of Object.keys(node)) {
      if (out.length >= limit) break;
      collectVideos(node[k], out, seen, limit);
    }
  }

  async function runVideoSearch(overrideQuery) {
    const q = String(overrideQuery != null ? overrideQuery : state.query).trim();
    if (!q) return;
    state.query = q;
    state.searching = true;
    state.error = null;
    state.recents = [q, ...state.recents.filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8);
    saveJson(KEYS.QUERY, q);
    saveJson(KEYS.RECENTS, state.recents);
    render();

    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAQ%253D%253D`;
      let html = '';
      if (window.DownByIt && window.DownByIt.fetch) {
        const res = await window.DownByIt.fetch(searchUrl, {
          headers: {
            'Accept-Language': 'en-US,en;q=0.9',
            Cookie: 'CONSENT=YES+cb.20240101-01-p0.en+FX+999'
          }
        });
        if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 0}`);
        html = res.text || '';
      } else {
        const r = await fetch(searchUrl);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        html = await r.text();
      }
      const jsonStr = extractYtInitialData(html);
      const parsed = jsonStr ? JSON.parse(jsonStr) : null;
      const out = [];
      collectVideos(parsed, out, new Set(), 24);
      state.results = out;
      state.error = out.length ? null : 'No videos found';
      saveJson(KEYS.RESULTS, out);
    } catch (e) {
      state.error = e.message || 'Search unavailable';
    }
    state.searching = false;
    syncNav();
    render();
  }

  function clearSearch() {
    state.query = '';
    state.results = [];
    state.error = null;
    state.searching = false;
    saveJson(KEYS.QUERY, '');
    saveJson(KEYS.RESULTS, []);
    syncNav();
    render();
  }

  /* ===================== DOWNLOAD DISPATCH ================================= */

  function inspectAndDownload(url, title, thumb) {
    const clean = String(url || '').trim();
    if (!clean) { toast('Enter a link'); return; }
    if (window.DownByIt && window.DownByIt.download) {
      window.DownByIt.download(clean, title || '', thumb || '', {});
    }
  }

  function quickGrab(url, title, thumb) {
    const clean = String(url || '').trim();
    if (!clean) { toast('Enter a link'); return; }
    if (window.DownByIt && window.DownByIt.quickDownload) {
      window.DownByIt.quickDownload(clean, title || '', thumb || '', {});
    } else if (window.DownByIt && window.DownByIt.download) {
      window.DownByIt.download(clean, title || '', thumb || '', {});
    }
  }

  /* ===================== RENDERERS ========================================= */

  function renderSearchPage() {
    const recentsHtml = !state.results.length && !state.searching && state.recents.length ? `
      <div class="section-head">
        <span class="section-label">Recent Searches</span>
        <button class="section-action" id="jm-clear-recents">Clear</button>
      </div>
      <div class="chip-strip">
        ${state.recents.map(r => `<button class="chip" data-quick-q="${esc(r)}">${esc(r)}</button>`).join('')}
      </div>
    ` : '';

    const discoverHtml = !state.results.length && !state.searching ? `
      <div class="section-head"><span class="section-label">Discover</span></div>
      <div class="chip-strip">
        ${QUICK_TOPICS.map(t => `<button class="chip accent" data-quick-q="${esc(t)}">${ICONS.search} ${esc(t)}</button>`).join('')}
      </div>
    ` : '';

    let resultsHtml = '';
    if (state.searching) {
      resultsHtml = `<div class="center-box"><div class="spinner"></div><span style="color:var(--text-2);font-size:13px;">Searching videos…</span></div>`;
    } else if (state.error) {
      resultsHtml = `<div class="center-box"><span style="color:var(--text-2);font-size:13.5px;">${esc(state.error)}</span></div>`;
    } else if (state.results.length) {
      resultsHtml = `
        <div class="section-head">
          <span class="section-label">${state.results.length} Videos</span>
          <button class="section-action" id="jm-clear-results">Clear</button>
        </div>
        <div class="video-list">
          ${state.results.map((v, idx) => `
            <div class="video-card" data-pick-video="${idx}">
              <div class="thumb-wrap">
                <img class="thumb-img" src="${esc(v.thumb)}" loading="lazy" alt="" />
                ${v.duration ? `<span class="dur-badge">${esc(v.duration)}</span>` : ''}
              </div>
              <div class="video-meta">
                <div class="video-title">${esc(v.title)}</div>
                <div class="video-sub">${esc(v.channel)}${v.views ? ` · ${esc(v.views)}` : ''}</div>
              </div>
              <button class="btn-round" data-quick-video="${idx}" aria-label="Quick Download">${ICONS.bolt}</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    return `
      <header class="page-header">
        <h1 class="page-title">Search</h1>
        <span class="header-badge">Media Hub</span>
      </header>
      <div class="search-row">
        <div class="search-box">
          ${ICONS.search}
          <input id="jm-search-input" class="search-input" type="search" placeholder="Search online videos…" value="${esc(state.query)}" />
          ${state.query || state.results.length ? `<button class="icon-clear" id="jm-search-clear" aria-label="Clear">×</button>` : ''}
        </div>
        <button class="btn-go" id="jm-search-go" aria-label="Search">${ICONS.arrow}</button>
      </div>
      ${recentsHtml}
      ${discoverHtml}
      ${resultsHtml}
    `;
  }

  function renderActiveDownloadsStrip() {
    const active = (state.downloads || []).filter(d => d.status === 'DOWNLOADING' || d.status === 'QUEUED' || d.status === 'ANALYZING' || d.status === 'MERGING');
    if (!active.length) return '';
    return `
      <div class="card">
        <div class="section-head">
          <span class="section-label">Active Downloads (${active.length})</span>
          <button class="section-action" id="jm-open-dl-tab">View All</button>
        </div>
        ${active.slice(0, 3).map(d => {
          const pct = Math.max(0, Math.min(100, Math.round(Number(d.progressPercent) || 0)));
          const spd = formatSpeed(d.speedBytesPerSec);
          return `
            <div class="dl-row" data-jump-downloads="1">
              <div class="dl-info">
                <div class="dl-name">${esc(d.title || d.fileName)}</div>
                <div class="dl-stats">${pct}%${spd ? ` · ↓ ${spd}` : ` · ${esc(d.status)}`}</div>
                <div class="dl-bar"><div class="dl-fill" style="width:${pct}%"></div></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderGrabPage() {
    return `
      <header class="page-header">
        <h1 class="page-title">Web Grab</h1>
        <span class="header-badge">Universal</span>
      </header>

      <div class="card">
        <div class="section-head"><span class="section-label">Smart Link Inspector</span></div>
        <div class="search-box">
          <input id="jm-grab-input" class="search-input" type="url" placeholder="Paste any video or stream link…" value="${esc(state.grabUrl)}" />
          ${state.grabUrl ? `<button class="icon-clear" id="jm-grab-clear">×</button>` : `<button class="icon-clear" id="jm-grab-paste" title="Paste">${ICONS.paste}</button>`}
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-primary" style="flex:1;" id="jm-grab-inspect">${ICONS.download} Options & Quality</button>
          <button class="btn btn-glass" id="jm-grab-fast">${ICONS.bolt} Fast</button>
        </div>
      </div>

      <div id="jm-active-slot">${renderActiveDownloadsStrip()}</div>

      <div class="card">
        <div class="section-head">
          <span class="section-label">Batch Links (1 per line)</span>
          <button class="section-action" id="jm-batch-clear">Clear</button>
        </div>
        <textarea id="jm-batch-input" class="batch-area" placeholder="https://...\nhttps://...">${esc(state.batchText)}</textarea>
        <button class="btn btn-primary" id="jm-batch-queue">${ICONS.download} Queue All Links</button>
      </div>

      <div class="section-head"><span class="section-label">Supported Extraction & Share Sheet</span></div>
      <div class="plat-grid">
        ${PLATFORMS.map(p => `
          <div class="plat-item">
            <div class="plat-name">${esc(p.name)}</div>
            <div class="plat-desc">${esc(p.desc)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function render() {
    const root = document.getElementById('app');
    if (!root) return;
    if (state.route.startsWith('#/grab')) root.innerHTML = renderGrabPage();
    else root.innerHTML = renderSearchPage();
    syncNav();

    const searchInp = document.getElementById('jm-search-input');
    if (searchInp) {
      searchInp.addEventListener('input', (e) => { state.query = e.target.value; });
      searchInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') runVideoSearch(); });
    }
    const grabInp = document.getElementById('jm-grab-input');
    if (grabInp) {
      grabInp.addEventListener('input', (e) => { state.grabUrl = e.target.value; });
      grabInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inspectAndDownload(state.grabUrl); });
    }
    const batchInp = document.getElementById('jm-batch-input');
    if (batchInp) {
      batchInp.addEventListener('input', (e) => { state.batchText = e.target.value; });
    }
  }

  /* ===================== NATIVE NAVIGATION & EVENTS ======================== */

  window.__downByItNavigate = (route) => {
    const clean = route && route.startsWith('#') ? route : `#${route || '/search'}`;
    if (state.route !== clean) {
      state.route = clean;
      window.history.replaceState(null, '', clean);
      render();
    }
  };

  window.__downByItReselect = (route) => {
    if (route && state.route !== route) {
      state.route = route;
      render();
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.__downByItBack = () => {
    if (state.route.startsWith('#/search') && (state.query || state.results.length)) {
      clearSearch();
      return;
    }
    if (state.route.startsWith('#/grab')) {
      state.route = '#/search';
      render();
    }
  };

  window.__downByItDownloadsUpdated = (list) => {
    const arr = Array.isArray(list) ? list : [];
    const sig = arr.map(d => `${d.id}:${d.status}:${Math.round((d.progressPercent || 0) / 5)}`).join('|');
    if (sig === state.downloadsSig) return;
    state.downloads = arr;
    state.downloadsSig = sig;
    const slot = document.getElementById('jm-active-slot');
    if (slot) slot.innerHTML = renderActiveDownloadsStrip();
  };

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('button, [data-pick-video], [data-jump-downloads]');
    if (!el) return;

    if (el.id === 'jm-search-go') { runVideoSearch(); return; }
    if (el.id === 'jm-search-clear' || el.id === 'jm-clear-results') { clearSearch(); return; }
    if (el.id === 'jm-clear-recents') { state.recents = []; saveJson(KEYS.RECENTS, []); render(); return; }
    if (el.dataset.quickQ) { runVideoSearch(el.dataset.quickQ); return; }

    if (el.dataset.quickVideo != null) {
      e.stopPropagation();
      const v = state.results[Number(el.dataset.quickVideo)];
      if (v) quickGrab(v.url, v.title, v.thumb);
      return;
    }
    if (el.dataset.pickVideo != null) {
      const v = state.results[Number(el.dataset.pickVideo)];
      if (v) inspectAndDownload(v.url, v.title, v.thumb);
      return;
    }

    if (el.id === 'jm-grab-clear') { state.grabUrl = ''; render(); return; }
    if (el.id === 'jm-grab-paste') {
      try {
        const txt = await navigator.clipboard.readText();
        if (txt) { state.grabUrl = txt.trim(); render(); }
      } catch (_) { toast('Tap field and paste'); }
      return;
    }
    if (el.id === 'jm-grab-inspect') { inspectAndDownload(state.grabUrl); return; }
    if (el.id === 'jm-grab-fast') { quickGrab(state.grabUrl); return; }

    if (el.id === 'jm-batch-clear') { state.batchText = ''; render(); return; }
    if (el.id === 'jm-batch-queue') {
      const urls = state.batchText.split(/\r?\n/).map(s => s.trim()).filter(s => /^https?:\/\//i.test(s));
      if (!urls.length) { toast('Paste valid https:// links'); return; }
      urls.forEach(u => quickGrab(u));
      state.batchText = '';
      render();
      toast(`Queued ${urls.length} links`);
      return;
    }

    if (el.id === 'jm-open-dl-tab' || el.dataset.jumpDownloads) {
      if (window.DownByIt && window.DownByIt.openNativeTab) window.DownByIt.openNativeTab('downloads');
    }
  });

  function boot() {
    if (window.DownByIt && window.DownByIt.getDownloads) state.downloads = window.DownByIt.getDownloads();
    render();
  }

  window.addEventListener('downbyit-ready', () => {
    if (window.DownByIt && window.DownByIt.getDownloads) state.downloads = window.DownByIt.getDownloads();
    render();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
