(() => {
  'use strict';

  /* ============================================================================
   * jubilant-memory v1.1.0 — DownByIt Add-On
   * Restores original 4-tab Apple HIG Search + Video/Audio Quality Picker
   * & multi-platform JS stream extractor (zero yt-dlp dependency).
   * ============================================================================ */

  const KEYS = {
    RECENTS: 'jm_recent_queries_v2',
    RESULTS: 'jm_last_results_v2',
    QUERY: 'jm_last_query_v2'
  };

  const QUICK_TOPICS = [
    '4K HDR',
    'Music Mix',
    'Tech Review',
    'Podcast',
    'Game Trailer',
    'Live Concert'
  ];

  const AUDIO_OPTIONS = [
    { id: 'mp3_320', label: '320 kbps · High', ext: 'mp3', sub: 'MP3 Audio' },
    { id: 'm4a_256', label: '256 kbps · AAC', ext: 'm4a', sub: 'M4A Audio' },
    { id: 'mp3_192', label: '192 kbps · Standard', ext: 'mp3', sub: 'MP3 Audio' },
    { id: 'opus_160', label: '160 kbps · WebM', ext: 'opus', sub: 'OPUS Audio' },
    { id: 'm4a_128', label: '128 kbps · Compact', ext: 'm4a', sub: 'M4A Audio' }
  ];

  const ICONS = {
    search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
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
    downloads: [],
    downloadsSig: '',
    sheet: null // { video, loading, error, mode: 'video'|'audio', container: 'mp4'|'mkv', streams: [], audioStream: null, selectedIdx: 0 }
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (window.DownByIt && window.DownByIt.showToast) window.DownByIt.showToast(msg);
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return 'Auto';
    if (n >= 1073741824) return `${(n / 1073741824).toFixed(2)} GB`;
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(n / 1024))} KB`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (!s) return '';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (x) => String(x).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
  }

  function looksLikeUrl(input) {
    const t = String(input || '').trim();
    return /^https?:\/\//i.test(t) || /^(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com|music\.youtube\.com|instagram\.com|reddit\.com|tiktok\.com|x\.com|twitter\.com|vimeo\.com)\//i.test(t);
  }

  function normalizeUrl(input) {
    const t = String(input || '').trim();
    return /^https?:\/\//i.test(t) ? t : `https://${t}`;
  }

  function extractVideoId(url) {
    const u = String(url || '');
    const m = u.match(/(?:v=|\/shorts\/|\/live\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function syncNav() {
    const canBack = Boolean(state.sheet || state.query || state.results.length);
    if (window.DownByIt && window.DownByIt.setDockVisible) {
      window.DownByIt.setDockVisible(!state.sheet);
    }
    if (window.DownByIt && window.DownByIt.updateNavState) {
      window.DownByIt.updateNavState(state.route || '#/search', canBack);
    }
  }

  async function nativeFetch(url, options) {
    if (window.DownByIt && window.DownByIt.fetch) {
      return await window.DownByIt.fetch(url, options || {});
    }
    const r = await fetch(url, options);
    return { ok: r.ok, status: r.status, finalUrl: r.url, text: await r.text() };
  }

  /* ===================== YOUTUBE SEARCH PARSER ============================= */

  function extractYtInitialData(html) {
    const markers = ['var ytInitialData = ', 'window["ytInitialData"] = '];
    for (const marker of markers) {
      const start = html.indexOf(marker);
      if (start < 0) continue;
      let i = start + marker.length;
      while (i < html.length && html[i] !== '{') i++;
      if (i >= html.length) continue;
      let depth = 0, inStr = false, escape = false;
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

  function textOf(obj) {
    if (!obj) return '';
    if (typeof obj.simpleText === 'string') return obj.simpleText;
    if (Array.isArray(obj.runs)) return obj.runs.map(r => r && r.text ? r.text : '').join('');
    return '';
  }

  function collectVideos(node, out, seen, limit) {
    if (!node || typeof node !== 'object' || out.length >= limit) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (out.length >= limit) break;
        collectVideos(item, out, seen, limit);
      }
      return;
    }
    if (node.videoRenderer && node.videoRenderer.videoId) {
      const vr = node.videoRenderer;
      const id = vr.videoId;
      if (!seen.has(id)) {
        seen.add(id);
        const thumbs = vr.thumbnail && Array.isArray(vr.thumbnail.thumbnails) ? vr.thumbnail.thumbnails : [];
        const bestThumb = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
        const title = textOf(vr.title);
        const channel = textOf(vr.ownerText) || textOf(vr.shortBylineText);
        const views = textOf(vr.shortViewCountText) || textOf(vr.viewCountText);
        const duration = textOf(vr.lengthText);
        if (title) {
          out.push({
            id,
            title,
            channel,
            views,
            duration: duration && !/live/i.test(duration) ? duration : (vr.lengthText ? duration : 'LIVE'),
            thumb: bestThumb,
            url: `https://www.youtube.com/watch?v=${id}`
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

  /* ===================== JS STREAM EXTRACTOR =============================== */

  async function resolveYouTubeStreams(videoId) {
    const res = await nativeFetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X;)',
        'X-YouTube-Client-Name': '5',
        'X-YouTube-Client-Version': '20.10.4'
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: 'IOS',
            clientVersion: '20.10.4',
            deviceMake: 'Apple',
            deviceModel: 'iPhone16,2',
            osName: 'iPhone',
            osVersion: '18.3.1.22D72',
            hl: 'en',
            gl: 'US'
          }
        },
        contentCheckOk: true,
        racyCheckOk: true
      })
    });
    if (!res || !res.ok || !res.text) {
      throw new Error(`Extractor status ${res ? res.status : 0}`);
    }
    const data = JSON.parse(res.text);
    const playStatus = data && data.playabilityStatus && data.playabilityStatus.status;
    if (playStatus && playStatus !== 'OK') {
      throw new Error((data.playabilityStatus && data.playabilityStatus.reason) || playStatus);
    }

    const details = data.videoDetails || {};
    const sd = data.streamingData || {};
    const adaptive = Array.isArray(sd.adaptiveFormats) ? sd.adaptiveFormats : [];
    const progressive = Array.isArray(sd.formats) ? sd.formats : [];
    const all = [...adaptive, ...progressive].filter(f => f && f.url);

    // Pick best AAC/M4A audio stream for FFmpeg muxing and pure audio downloads
    const audios = all
      .filter(f => String(f.mimeType || '').startsWith('audio/'))
      .sort((a, b) => {
        const aM4a = String(a.mimeType || '').includes('mp4a') ? 1 : 0;
        const bM4a = String(b.mimeType || '').includes('mp4a') ? 1 : 0;
        if (aM4a !== bM4a) return bM4a - aM4a;
        return (b.bitrate || 0) - (a.bitrate || 0);
      });
    const bestAudio = audios[0] || null;

    const durSec = Number(details.lengthSeconds || 0);
    const estimateBytes = (fmt) => {
      const cl = Number(fmt.contentLength || 0);
      if (cl > 0) return cl;
      const br = Number(fmt.bitrate || 0);
      return durSec > 0 && br > 0 ? Math.round((br / 8) * durSec) : 0;
    };

    const audioBytes = bestAudio ? estimateBytes(bestAudio) : 0;
    const hlsUrl = sd.hlsManifestUrl || null;

    // Deduplicate video qualities cleanly (1080p/720p/480p/360p/240p/144p), preferring AVC1/MP4
    const byHeight = new Map();
    for (const f of all) {
      const mime = String(f.mimeType || '');
      if (!mime.startsWith('video/')) continue;
      const h = Number(f.height || 0);
      if (!h) continue;
      const isMuxed = mime.includes('mp4a') || (progressive.includes(f) && (f.audioQuality || '').length > 0);
      const isMp4 = mime.includes('video/mp4');
      const fps = Number(f.fps || 30);
      const score = (isMp4 ? 10000 : 0) + (fps >= 50 ? 500 : 0) + (isMuxed ? 200 : 0) + (f.bitrate || 0) / 100000;
      const prev = byHeight.get(h);
      if (!prev || score > prev._score) {
        const rawBytes = estimateBytes(f);
        const totalBytes = rawBytes > 0 ? rawBytes + (!isMuxed ? audioBytes : 0) : 0;
        byHeight.set(h, {
          height: h,
          fps,
          label: `${h}p${fps >= 50 ? `${fps}` : ''}`,
          badge: h >= 1080 ? 'Full HD' : (h >= 720 ? 'HD' : (h >= 480 ? 'SD' : 'Data Saver')),
          url: f.url,
          audioUrl: !isMuxed && bestAudio ? bestAudio.url : '',
          bytes: totalBytes,
          _score: score
        });
      }
    }

    const streams = Array.from(byHeight.values()).sort((a, b) => b.height - a.height);
    if (!streams.length && hlsUrl) {
      streams.push({
        height: 1080,
        fps: 30,
        label: 'Best Adaptive (HLS)',
        badge: 'Auto',
        url: hlsUrl,
        audioUrl: '',
        bytes: 0
      });
    }

    return {
      title: details.title || '',
      channel: details.author || '',
      duration: formatDuration(durSec),
      streams,
      bestAudio: bestAudio ? { url: bestAudio.url, bytes: audioBytes } : null,
      hlsUrl
    };
  }

  async function resolveGenericWebUrl(url) {
    const clean = normalizeUrl(url);
    try {
      const res = await nativeFetch(clean, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0 Mobile Safari/537.36' }
      });
      if (!res || !res.ok || !res.text) return { directUrl: clean, title: '', thumb: '' };
      const html = res.text;
      const pickMeta = (prop) => {
        const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
        const m = html.match(re);
        return m ? m[1] : '';
      };
      const title = pickMeta('og:title') || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
      const thumb = pickMeta('og:image') || '';
      let media = pickMeta('og:video:secure_url') || pickMeta('og:video:url') || pickMeta('og:video');
      if (!media) {
        const directMatch = html.match(/https?:\/\/[^"'\\s<>]+\.(?:m3u8|mp4)(?:\?[^"'\\s<>]*)?/i);
        if (directMatch) media = directMatch[0].replace(/&amp;/g, '&');
      }
      return { directUrl: media || clean, title, thumb };
    } catch (_) {
      return { directUrl: clean, title: '', thumb: '' };
    }
  }

  /* ===================== ACTIONS & SEARCH ================================== */

  async function runQueryOrUrl(override) {
    const raw = String(override != null ? override : state.query).trim();
    if (!raw) return;

    if (looksLikeUrl(raw)) {
      const url = normalizeUrl(raw);
      const vid = extractVideoId(url);
      if (vid) {
        openQualitySheet({
          id: vid,
          title: 'Resolving video…',
          channel: 'YouTube',
          duration: '',
          thumb: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          url
        });
        return;
      }
      // Generic link: inspect metadata via JS or hand off directly to native AddDownloadSheet
      state.searching = true;
      state.error = null;
      render();
      const meta = await resolveGenericWebUrl(url);
      state.searching = false;
      render();
      if (window.DownByIt && window.DownByIt.download) {
        window.DownByIt.download(meta.directUrl || url, meta.title || '', meta.thumb || '', {});
      }
      return;
    }

    state.query = raw;
    state.searching = true;
    state.error = null;
    state.recents = [raw, ...state.recents.filter(x => x.toLowerCase() !== raw.toLowerCase())].slice(0, 8);
    saveJson(KEYS.QUERY, raw);
    saveJson(KEYS.RECENTS, state.recents);
    syncNav();
    render();

    try {
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(raw)}&sp=EgIQAQ%253D%253D`;
      const res = await nativeFetch(searchUrl, {
        headers: {
          'Accept-Language': 'en-US,en;q=0.9',
          Cookie: 'CONSENT=YES+cb.20240101-01-p0.en+FX+999'
        }
      });
      if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : 0}`);
      const jsonStr = extractYtInitialData(res.text || '');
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

  async function openQualitySheet(video) {
    state.sheet = {
      video: { ...video },
      loading: true,
      error: null,
      mode: 'video',
      container: 'mp4',
      streams: [],
      bestAudio: null,
      selectedIdx: 0,
      audioIdx: 0
    };
    syncNav();
    render();

    try {
      const info = await resolveYouTubeStreams(video.id);
      if (!state.sheet || state.sheet.video.id !== video.id) return;
      if (info.title) state.sheet.video.title = info.title;
      if (info.channel) state.sheet.video.channel = info.channel;
      if (info.duration) state.sheet.video.duration = info.duration;
      state.sheet.streams = info.streams;
      state.sheet.bestAudio = info.bestAudio;
      state.sheet.loading = false;
      if (!info.streams.length && !info.bestAudio) {
        state.sheet.error = 'No downloadable streams found';
      }
      render();
    } catch (e) {
      if (!state.sheet || state.sheet.video.id !== video.id) return;
      state.sheet.loading = false;
      state.sheet.error = e.message || 'Could not resolve streams';
      render();
    }
  }

  function closeSheet() {
    state.sheet = null;
    syncNav();
    render();
  }

  function triggerSelectedDownload(openInspectSheet) {
    const sh = state.sheet;
    if (!sh) return;
    const v = sh.video;

    if (openInspectSheet) {
      const chosen = sh.mode === 'audio' ? sh.bestAudio : sh.streams[sh.selectedIdx];
      const urlToInspect = (chosen && chosen.url) || v.url;
      const headers = {};
      if (sh.mode === 'audio') {
        const aOpt = AUDIO_OPTIONS[sh.audioIdx] || AUDIO_OPTIONS[0];
        headers['X-DownByIt-Audio-Only'] = '1';
        headers['X-DownByIt-Audio-Ext'] = aOpt.ext;
        headers['X-DownByIt-Quality'] = aOpt.label;
      } else if (chosen) {
        headers['X-DownByIt-Container'] = sh.container;
        headers['X-DownByIt-Quality'] = chosen.label || '';
        if (chosen.audioUrl) headers['X-DownByIt-Audio-Url'] = chosen.audioUrl;
      }
      closeSheet();
      if (window.DownByIt && window.DownByIt.download) {
        window.DownByIt.download(urlToInspect, v.title, v.thumb, headers);
      }
      return;
    }

    if (sh.mode === 'audio') {
      const aOpt = AUDIO_OPTIONS[sh.audioIdx] || AUDIO_OPTIONS[0];
      const targetUrl = (sh.bestAudio && sh.bestAudio.url) || '';
      if (!targetUrl) { toast('Audio stream unavailable'); return; }
      closeSheet();
      window.DownByIt.quickDownload(targetUrl, v.title, v.thumb, {
        'X-DownByIt-Audio-Only': '1',
        'X-DownByIt-Audio-Ext': aOpt.ext,
        'X-DownByIt-Quality': aOpt.label
      });
      return;
    }

    const chosen = sh.streams[sh.selectedIdx];
    if (!chosen || !chosen.url) { toast('Select a quality'); return; }
    const headers = {
      'X-DownByIt-Container': sh.container,
      'X-DownByIt-Quality': chosen.label
    };
    if (chosen.audioUrl) {
      headers['X-DownByIt-Audio-Url'] = chosen.audioUrl;
    }
    closeSheet();
    window.DownByIt.quickDownload(chosen.url, v.title, v.thumb, headers);
  }

  /* ===================== RENDERERS ========================================= */

  function renderActiveStrip() {
    const active = (state.downloads || []).filter(d => d.status === 'DOWNLOADING' || d.status === 'QUEUED');
    if (!active.length) return '';
    const first = active[0];
    const pct = Math.max(0, Math.min(100, Math.round(first.progressPercent || 0)));
    const label = active.length > 1
      ? `${first.fileName} (+${active.length - 1} more)`
      : first.fileName;
    return `
      <div class="active-pill" data-jump-downloads="1">
        <span class="active-dot"></span>
        <span class="active-text">${esc(label)}</span>
        <span class="active-pct">${pct}%</span>
      </div>
    `;
  }

  function renderSheet() {
    const sh = state.sheet;
    if (!sh) return '';
    const v = sh.video;

    let scrollHtml = '';
    let footerHtml = '';
    if (sh.loading) {
      scrollHtml = `
        <div class="status-card" style="margin-top:0">
          <div class="spinner"></div>
          <div class="status-title">Fetching qualities…</div>
        </div>
      `;
    } else if (sh.error) {
      scrollHtml = `
        <div class="status-card" style="margin-top:0; margin-bottom:14px">
          <div class="status-title">${esc(sh.error)}</div>
          <p class="status-sub">You can still open this link in Downloader or Private Browser.</p>
        </div>
      `;
      footerHtml = `
        <div class="sheet-actions" style="grid-template-columns: 1fr">
          <button class="btn-primary" id="jm-sheet-inspect">Open in Downloader</button>
        </div>
      `;
    } else {
      const segHtml = `
        <div class="seg-control">
          <button class="seg-btn ${sh.mode === 'video' ? 'active' : ''}" data-sheet-mode="video">Video</button>
          <button class="seg-btn ${sh.mode === 'audio' ? 'active' : ''}" data-sheet-mode="audio">Audio</button>
        </div>
      `;

      let listHtml = '';
      if (sh.mode === 'video') {
        const containerPills = `
          <div class="fmt-pills">
            <button class="fmt-pill ${sh.container === 'mp4' ? 'active' : ''}" data-container="mp4">MP4</button>
            <button class="fmt-pill ${sh.container === 'mkv' ? 'active' : ''}" data-container="mkv">MKV</button>
          </div>
        `;
        listHtml = containerPills + `
          <div class="quality-list">
            ${sh.streams.map((s, idx) => `
              <button class="quality-row ${sh.selectedIdx === idx ? 'selected' : ''}" data-q-idx="${idx}">
                <div>
                  <div class="q-main">${esc(s.label)} · ${esc(sh.container.toUpperCase())}</div>
                  <div class="q-meta">${esc(s.badge)}${s.audioUrl ? ' · Video + Audio' : ''}</div>
                </div>
                <div class="q-size">${esc(formatBytes(s.bytes))}</div>
              </button>
            `).join('')}
          </div>
        `;
      } else {
        const baseAudioBytes = sh.bestAudio ? sh.bestAudio.bytes : 0;
        listHtml = `
          <div class="quality-list">
            ${AUDIO_OPTIONS.map((a, idx) => `
              <button class="quality-row ${sh.audioIdx === idx ? 'selected' : ''}" data-a-idx="${idx}">
                <div>
                  <div class="q-main">${esc(a.label)}</div>
                  <div class="q-meta">${esc(a.sub)}</div>
                </div>
                <div class="q-size">${esc(baseAudioBytes ? formatBytes(baseAudioBytes) : a.ext.toUpperCase())}</div>
              </button>
            `).join('')}
          </div>
        `;
      }

      scrollHtml = `${segHtml}${listHtml}`;
      footerHtml = `
        <div class="sheet-actions">
          <button class="btn-secondary" id="jm-sheet-inspect">Options</button>
          <button class="btn-primary" id="jm-sheet-download">Download</button>
        </div>
      `;
    }

    return `
      <div class="sheet-backdrop" id="jm-sheet-backdrop">
        <div class="sheet-panel">
          <div class="sheet-handle"></div>
          <div class="sheet-head">
            <img class="sheet-thumb" src="${esc(v.thumb)}" alt="" />
            <div style="min-width:0; flex:1">
              <h3 class="sheet-title">${esc(v.title)}</h3>
              <p class="sheet-sub">${esc([v.channel, v.duration].filter(Boolean).join(' · '))}</p>
            </div>
          </div>
          <div class="sheet-scroll-body">${scrollHtml}</div>
          ${footerHtml}
        </div>
      </div>
    `;
  }

  function render() {
    const root = document.getElementById('app');
    if (!root) return;

    const recentsHtml = !state.results.length && !state.searching && state.recents.length ? `
      <div class="section-head">
        <span class="section-label">Recent</span>
        <button class="section-action" id="jm-clear-recents">Clear</button>
      </div>
      <div class="chip-strip">
        ${state.recents.map(r => `<button class="chip" data-quick-q="${esc(r)}">${esc(r)}</button>`).join('')}
      </div>
    ` : '';

    const discoverHtml = !state.results.length && !state.searching ? `
      <div class="section-head"><span class="section-label">Discover</span></div>
      <div class="chip-strip">
        ${QUICK_TOPICS.map(t => `<button class="chip" data-quick-q="${esc(t)}">${esc(t)}</button>`).join('')}
      </div>
    ` : '';

    let contentHtml = '';
    if (state.searching) {
      contentHtml = `
        <div class="status-card">
          <div class="spinner"></div>
          <div class="status-title">Searching…</div>
        </div>
      `;
    } else if (state.error) {
      contentHtml = `
        <div class="status-card">
          <div class="status-title">${esc(state.error)}</div>
        </div>
      `;
    } else if (state.results.length) {
      contentHtml = `
        <div class="section-head">
          <span class="section-label">${state.results.length} Results</span>
          <button class="section-action" id="jm-clear-results">Clear</button>
        </div>
        <div class="result-list">
          ${state.results.map((v, i) => `
            <div class="video-card" data-open-video="${i}">
              <div class="thumb-wrap">
                <img class="thumb-img" src="${esc(v.thumb)}" loading="lazy" alt="" />
                ${v.duration ? `<span class="dur-badge">${esc(v.duration)}</span>` : ''}
              </div>
              <div class="video-meta">
                <p class="video-title">${esc(v.title)}</p>
                <p class="video-sub">${esc([v.channel, v.views].filter(Boolean).join(' · '))}</p>
              </div>
              <button class="dl-circle" data-open-video="${i}" aria-label="Download">
                ${ICONS.download}
              </button>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      contentHtml = recentsHtml + discoverHtml;
    }

    root.innerHTML = `
      <div class="top-header">
        <h1 class="large-title">Search</h1>
        <button class="icon-pill-btn" id="jm-paste-link">${ICONS.paste}<span>Paste Link</span></button>
      </div>
      <div id="jm-active-slot">${renderActiveStrip()}</div>
      <div class="search-row">
        <div class="search-box">
          ${ICONS.search}
          <input id="jm-q-input" class="search-input" type="search" enterkeyhint="search"
            placeholder="Search videos or paste link" value="${esc(state.query)}" />
          ${(state.query || state.results.length) ? '<button class="clear-x" id="jm-search-clear" aria-label="Clear">×</button>' : ''}
        </div>
        <button class="go-btn" id="jm-search-go">Go</button>
      </div>
      ${contentHtml}
      ${renderSheet()}
    `;

    const input = document.getElementById('jm-q-input');
    if (input) {
      input.addEventListener('input', (e) => { state.query = e.target.value; });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); runQueryOrUrl(); }
      });
    }
  }

  /* ===================== HOST LIFECYCLE & EVENTS =========================== */

  window.__downByItNavigate = (route) => {
    state.route = route || '#/search';
    syncNav();
    render();
  };

  window.__downByItReselect = () => {
    if (state.sheet) { closeSheet(); return; }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.__downByItBack = () => {
    if (state.sheet) { closeSheet(); return; }
    if (state.query || state.results.length) { clearSearch(); }
  };

  window.__downByItDownloadsUpdated = (list) => {
    const arr = Array.isArray(list) ? list : [];
    const sig = arr.map(d => `${d.id}:${d.status}:${Math.round((d.progressPercent || 0) / 5)}`).join('|');
    if (sig === state.downloadsSig) return;
    state.downloads = arr;
    state.downloadsSig = sig;
    const slot = document.getElementById('jm-active-slot');
    if (slot) slot.innerHTML = renderActiveStrip();
  };

  document.addEventListener('click', async (e) => {
    if (e.target && e.target.id === 'jm-sheet-backdrop') {
      closeSheet();
      return;
    }

    const el = e.target.closest('button, [data-open-video], [data-jump-downloads]');
    if (!el) return;

    if (el.id === 'jm-search-go') { runQueryOrUrl(); return; }
    if (el.id === 'jm-search-clear' || el.id === 'jm-clear-results') { clearSearch(); return; }
    if (el.id === 'jm-clear-recents') { state.recents = []; saveJson(KEYS.RECENTS, []); render(); return; }
    if (el.id === 'jm-paste-link') {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip && clip.trim()) {
          state.query = clip.trim();
          runQueryOrUrl(state.query);
        } else {
          toast('Clipboard empty');
        }
      } catch (_) {
        toast('Paste link in search box');
      }
      return;
    }
    if (el.dataset.quickQ) { runQueryOrUrl(el.dataset.quickQ); return; }
    if (el.dataset.openVideo != null) {
      e.stopPropagation();
      const v = state.results[Number(el.dataset.openVideo)];
      if (v) openQualitySheet(v);
      return;
    }

    if (el.dataset.sheetMode && state.sheet) {
      state.sheet.mode = el.dataset.sheetMode;
      render();
      return;
    }
    if (el.dataset.container && state.sheet) {
      state.sheet.container = el.dataset.container;
      render();
      return;
    }
    if (el.dataset.qIdx != null && state.sheet) {
      state.sheet.selectedIdx = Number(el.dataset.qIdx);
      render();
      return;
    }
    if (el.dataset.aIdx != null && state.sheet) {
      state.sheet.audioIdx = Number(el.dataset.aIdx);
      render();
      return;
    }
    if (el.id === 'jm-sheet-inspect') { triggerSelectedDownload(true); return; }
    if (el.id === 'jm-sheet-download') { triggerSelectedDownload(false); return; }
    if (el.dataset.jumpDownloads) {
      if (window.DownByIt && window.DownByIt.openNativeTab) window.DownByIt.openNativeTab('downloads');
    }
  });

  function applyHostTheme(themeObj) {
    const t = themeObj || (window.DownByIt && window.DownByIt.getTheme ? window.DownByIt.getTheme() : null);
    if (!t) return;
    const mode = t.mode || (t.isDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = t.isDark ? 'dark' : 'light';
  }

  window.__downByItThemeUpdated = (t) => { applyHostTheme(t); };

  function boot() {
    applyHostTheme();
    if (window.DownByIt && window.DownByIt.getDownloads) state.downloads = window.DownByIt.getDownloads();
    syncNav();
    render();
  }

  window.addEventListener('downbyit-ready', boot);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
