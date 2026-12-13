(() => {
  'use strict';

  /* ============================================================================
   * jubilant-memory v2.0.0 — Media Search & Stream (DownByIt Add-On)
   * - Inline YouTube Search + Shorts/Reels Vertical & 16:9 Video Previews
   * - YouTube BotGuard PoToken (pot=) stream extraction via Chromium WebView
   * - Multi-Platform Extractors: Instagram, Reddit, Pinterest, TikTok, X,
   *   Pornhub, xHamster (DoH + mirrors), Vimeo & Universal Embedded Players
   * - Share Sheet Direct URL Handling via window.__downByItHandleUrl(url)
   * ============================================================================ */

  const KEYS = {
    RECENTS: 'jm_recent_queries_v3',
    RESULTS: 'jm_last_results_v3',
    QUERY: 'jm_last_query_v3'
  };

  const QUICK_TOPICS = [
    '4K HDR',
    'Shorts',
    'Lo-Fi Mix',
    'Tech Review',
    'Podcast',
    'Game Trailer'
  ];

  const AUDIO_OPTIONS = [
    { id: 'mp3_320', label: '320 kbps · High', ext: 'mp3', sub: 'MP3 Audio' },
    { id: 'm4a_256', label: '256 kbps · AAC', ext: 'm4a', sub: 'M4A Audio' },
    { id: 'mp3_192', label: '192 kbps · Standard', ext: 'mp3', sub: 'MP3 Audio' },
    { id: 'opus_160', label: '160 kbps · WebM', ext: 'opus', sub: 'OPUS Audio' },
    { id: 'm4a_128', label: '128 kbps · Compact', ext: 'm4a', sub: 'M4A Audio' }
  ];

  const IOS_UA = 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X;)';
  const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
  const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36';

  const INVIDIOUS_INSTANCES = [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://yewtu.be'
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
    sheet: null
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
    if (/^https?:\/\//i.test(t)) return true;
    return /^(?:[a-z0-9-]+\.)+(?:com|net|org|io|tv|co|me|it|ly|ru|to|gg|bz|xxx|porn|desi)\b/i.test(t);
  }

  function normalizeUrl(input) {
    const t = String(input || '').trim();
    return /^https?:\/\//i.test(t) ? t : `https://${t}`;
  }

  function extractYouTubeId(url) {
    const m = String(url || '').match(/(?:v=|\/shorts\/|\/live\/|\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }

  function decodeEntities(str) {
    return String(str || '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\\u0026/g, '&')
      .replace(/\\\//g, '/');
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

  async function nativeSniff(url, opts) {
    if (window.DownByIt && window.DownByIt.sniffMedia) {
      return await window.DownByIt.sniffMedia(url, opts || {});
    }
    return { ok: false, streams: [], domVideos: [], iframes: [] };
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
        const navUrl = vr.navigationEndpoint && vr.navigationEndpoint.commandMetadata && vr.navigationEndpoint.commandMetadata.webCommandMetadata && vr.navigationEndpoint.commandMetadata.webCommandMetadata.url;
        const isShort = Boolean(navUrl && navUrl.includes('/shorts/'));
        if (title) {
          out.push({
            id,
            title,
            channel,
            views,
            duration: duration && !/live/i.test(duration) ? duration : (vr.lengthText ? duration : 'LIVE'),
            thumb: bestThumb,
            url: isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
            platform: isShort ? 'YouTube Shorts' : 'YouTube',
            isVertical: isShort
          });
        }
      }
      return;
    }
    if (node.reelItemRenderer && node.reelItemRenderer.videoId) {
      const rr = node.reelItemRenderer;
      const id = rr.videoId;
      if (!seen.has(id)) {
        seen.add(id);
        const thumbs = rr.thumbnail && Array.isArray(rr.thumbnail.thumbnails) ? rr.thumbnail.thumbnails : [];
        const bestThumb = thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${id}/oardefault.jpg`;
        const title = textOf(rr.headline) || 'YouTube Short';
        out.push({
          id,
          title,
          channel: 'YouTube Shorts',
          views: textOf(rr.viewCountText),
          duration: 'Shorts',
          thumb: bestThumb,
          url: `https://www.youtube.com/shorts/${id}`,
          platform: 'YouTube Shorts',
          isVertical: true
        });
      }
      return;
    }
    for (const k of Object.keys(node)) {
      if (out.length >= limit) break;
      collectVideos(node[k], out, seen, limit);
    }
  }

  /* ===================== YOUTUBE EXTRACTOR (PoToken-SAFE!) ================= */

  function stripRangeQueryParams(rawUrl) {
    try {
      const u = new URL(rawUrl);
      ['range', 'rn', 'rbuf', 'ump', 'srfvp', 'alr'].forEach(p => u.searchParams.delete(p));
      return u.toString();
    } catch (_) {
      return rawUrl;
    }
  }

  function qualityTagToYtLabel(height) {
    const h = Number(height) || 720;
    if (h >= 2160) return 'hd2160';
    if (h >= 1440) return 'hd1440';
    if (h >= 1080) return 'hd1080';
    if (h >= 720) return 'hd720';
    if (h >= 480) return 'large';
    if (h >= 360) return 'medium';
    return 'small';
  }

  async function resolveYouTubeMetadataFast(videoId, isShortUrl) {
    // Query IOS client purely for rich metadata, exact quality sizes, and preview frame
    let title = '';
    let channel = '';
    let duration = '';
    let poster = isShortUrl
      ? `https://i.ytimg.com/vi/${videoId}/oardefault.jpg`
      : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const byHeight = new Map();
    let bestAudioSize = 0;

    try {
      const res = await nativeFetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': IOS_UA,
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
      if (res && res.ok && res.text) {
        const data = JSON.parse(res.text);
        const det = data.videoDetails || {};
        title = det.title || title;
        channel = det.author || channel;
        const durSec = Number(det.lengthSeconds || 0);
        duration = formatDuration(durSec);
        const thumbs = det.thumbnail && Array.isArray(det.thumbnail.thumbnails) ? det.thumbnail.thumbnails : [];
        if (thumbs.length) poster = thumbs[thumbs.length - 1].url || poster;

        const sd = data.streamingData || {};
        const all = [...(sd.adaptiveFormats || []), ...(sd.formats || [])];
        const est = (f) => {
          const cl = Number(f.contentLength || 0);
          if (cl > 0) return cl;
          const br = Number(f.bitrate || 0);
          return durSec > 0 && br > 0 ? Math.round((br / 8) * durSec) : 0;
        };

        const bestAud = all.filter(f => String(f.mimeType || '').startsWith('audio/'))
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
        if (bestAud) bestAudioSize = est(bestAud);

        for (const f of all) {
          const mime = String(f.mimeType || '');
          if (!mime.startsWith('video/')) continue;
          const h = Number(f.height || 0);
          if (!h) continue;
          // Prioritize avc1 (H.264) over av01/vp9 for universal MP4 speed & playback
          const isAvc = mime.includes('avc1');
          const isMp4 = mime.includes('video/mp4');
          const fps = Number(f.fps || 30);
          const score = (isAvc ? 20000 : 0) + (isMp4 ? 8000 : 0) + (fps >= 50 ? 400 : 0) + (f.bitrate || 0) / 100000;
          const prev = byHeight.get(h);
          if (!prev || score > prev._score) {
            const rawB = est(f);
            byHeight.set(h, {
              height: h,
              fps,
              label: `${h}p${fps >= 50 ? fps : ''}`,
              badge: h >= 2160 ? '4K' : (h >= 1440 ? '2K' : (h >= 1080 ? 'Full HD' : (h >= 720 ? 'HD' : (h >= 480 ? 'SD' : 'Data Saver')))),
              bytes: rawB > 0 ? rawB + bestAudioSize : 0,
              itag: f.itag,
              ytWatchId: videoId,
              url: '', // Resolved via PoToken Chromium WebView or Invidious at dispatch time
              audioUrl: '',
              _score: score
            });
          }
        }
      }
    } catch (_) {}

    if (!title) {
      try {
        const oe = await nativeFetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`);
        if (oe && oe.ok && oe.text) {
          const oj = JSON.parse(oe.text);
          title = oj.title || title;
          channel = oj.author_name || channel;
          poster = oj.thumbnail_url || poster;
        }
      } catch (_) {}
    }

    const streams = Array.from(byHeight.values()).sort((a, b) => b.height - a.height);
    if (!streams.length) {
      streams.push(
        { height: 1080, fps: 30, label: '1080p', badge: 'Full HD', bytes: 0, ytWatchId: videoId, url: '', audioUrl: '' },
        { height: 720, fps: 30, label: '720p', badge: 'HD', bytes: 0, ytWatchId: videoId, url: '', audioUrl: '' },
        { height: 360, fps: 30, label: '360p', badge: 'SD', bytes: 0, ytWatchId: videoId, url: '', audioUrl: '' }
      );
    }

    return {
      platform: isShortUrl ? 'YouTube Shorts' : 'YouTube',
      isVertical: Boolean(isShortUrl),
      title: title || 'YouTube Video',
      channel: channel || 'YouTube',
      duration,
      poster,
      streams,
      bestAudio: { bytes: bestAudioSize, ytWatchId: videoId, url: '' },
      previewUrl: ''
    };
  }

  /**
   * Mints genuine BotGuard poToken (pot=) + deciphered n= playable streams inside
   * Android Chromium WebView for YouTube, bypassing the unauthenticated >1MB 403 cap!
   */
  async function resolveLiveYouTubeStreams(videoId, preferredHeight, audioOnly) {
    const qTag = qualityTagToYtLabel(preferredHeight);
    const evalJs = `
      setTimeout(function(){
        try{
          var p = document.getElementById('movie_player');
          if(p && p.setPlaybackQualityRange) p.setPlaybackQualityRange('${qTag}','${qTag}');
          if(p && p.playVideo) p.playVideo();
        }catch(e){}
      }, 900);
    `;

    // 1. Primary: Mobile Watch page inside real Chromium WebView (mints real pot= on googlevideo!)
    let sniff = await nativeSniff(`https://m.youtube.com/watch?v=${videoId}`, {
      waitMs: 7800,
      userAgent: MOBILE_UA,
      cookies: 'CONSENT=YES+cb.20240101-01-p0.en+FX+999',
      evalScript: evalJs,
      stopOnMatch: false
    });

    let streams = Array.isArray(sniff.streams) ? sniff.streams : [];
    if (!streams.some(s => s && s.url && s.url.includes('googlevideo.com/videoplayback'))) {
      sniff = await nativeSniff(`https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1`, {
        waitMs: 6800,
        userAgent: MOBILE_UA,
        referer: 'https://www.youtube.com/',
        cookies: 'CONSENT=YES+cb.20240101-01-p0.en+FX+999',
        evalScript: evalJs,
        stopOnMatch: false
      });
      streams = Array.isArray(sniff.streams) ? sniff.streams : [];
    }
    const cookies = sniff.cookies || '';
    const ua = sniff.userAgent || MOBILE_UA;

    const googlevideoAll = streams.filter(s => s && s.url && s.url.includes('googlevideo.com/videoplayback'));
    const withPot = googlevideoAll.filter(s => s.url.includes('pot='));
    const pool = withPot.length ? withPot : googlevideoAll;

    let bestVideoUrl = '';
    let bestAudioUrl = '';

    for (const s of pool) {
      const u = s.url;
      const isAudioMime = s.isAudio || u.includes('mime=audio');
      if (isAudioMime) {
        if (!bestAudioUrl || u.includes('itag=140')) bestAudioUrl = stripRangeQueryParams(u);
      } else {
        bestVideoUrl = stripRangeQueryParams(u);
      }
    }

    if (!bestVideoUrl && Array.isArray(sniff.domVideos)) {
      const domV = sniff.domVideos.find(u => u && u.startsWith('http') && !u.startsWith('blob:'));
      if (domV) bestVideoUrl = stripRangeQueryParams(domV);
    }

    if (audioOnly && bestAudioUrl) {
      return {
        url: bestAudioUrl,
        audioUrl: '',
        headers: {
          'User-Agent': ua,
          'Referer': 'https://m.youtube.com/',
          ...(cookies ? { 'Cookie': cookies } : {})
        }
      };
    }

    if (bestVideoUrl && (bestAudioUrl || audioOnly)) {
      return {
        url: audioOnly ? bestAudioUrl : bestVideoUrl,
        audioUrl: audioOnly ? '' : bestAudioUrl,
        headers: {
          'User-Agent': ua,
          'Referer': 'https://m.youtube.com/',
          ...(cookies ? { 'Cookie': cookies } : {})
        }
      };
    }

    // 2. Fallback: Public Invidious instances (direct non-PoToken streams when instance healthy)
    for (const inst of INVIDIOUS_INSTANCES) {
      try {
        const res = await nativeFetch(`${inst}/api/v1/videos/${videoId}`);
        if (!res || !res.ok || !res.text) continue;
        const j = JSON.parse(res.text);
        const ad = Array.isArray(j.adaptiveStreams) ? j.adaptiveStreams : [];
        const fmt = Array.isArray(j.formatStreams) ? j.formatStreams : [];
        const aStream = ad.find(s => String(s.type || '').startsWith('audio/mp4')) || ad.find(s => String(s.type || '').startsWith('audio/'));
        const vStream = ad
          .filter(s => String(s.type || '').startsWith('video/mp4'))
          .sort((a, b) => Math.abs(parseInt(a.qualityLabel || '0', 10) - preferredHeight) - Math.abs(parseInt(b.qualityLabel || '0', 10) - preferredHeight))[0];
        if (audioOnly && aStream && aStream.url) {
          return { url: aStream.url, audioUrl: '', headers: { 'User-Agent': DESKTOP_UA } };
        }
        if (vStream && vStream.url && aStream && aStream.url) {
          return { url: vStream.url, audioUrl: aStream.url, headers: { 'User-Agent': DESKTOP_UA } };
        }
        if (fmt.length && fmt[0].url) {
          return { url: fmt[fmt.length - 1].url, audioUrl: '', headers: { 'User-Agent': DESKTOP_UA } };
        }
      } catch (_) {}
    }

    if (bestVideoUrl) {
      return {
        url: bestVideoUrl,
        audioUrl: bestAudioUrl,
        headers: { 'User-Agent': ua, 'Referer': 'https://m.youtube.com/' }
      };
    }

    throw new Error('Could not acquire playable YouTube stream token; try opening in Private Browser');
  }

  /* ===================== MULTI-PLATFORM EXTRACTORS ========================= */

  function pickMeta(html, prop) {
    const r1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
    const r2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
    const m = html.match(r1) || html.match(r2);
    return m ? decodeEntities(m[1]) : '';
  }

  function normalizeSniffResult(sniff, fallbackTitle, platformLabel, isVerticalDefault) {
    const streamsRaw = Array.isArray(sniff.streams) ? sniff.streams : [];
    const domVideos = Array.isArray(sniff.domVideos) ? sniff.domVideos : [];
    const seen = new Set();
    const streams = [];

    const addStream = (u, label, badge, audioUrl) => {
      const clean = decodeEntities(u);
      if (!clean || !/^https?:/i.test(clean) || clean.startsWith('blob:') || seen.has(clean)) return;
      seen.add(clean);
      const qMatch = clean.match(/(?:^|[^0-9])(2160|1440|1080|720|480|360|240)p?/i);
      const h = qMatch ? Number(qMatch[1]) : (sniff.videoHeight || 720);
      streams.push({
        height: h,
        fps: 30,
        label: label || (clean.includes('.m3u8') ? 'HD Stream (HLS)' : `${h}p`),
        badge: badge || (clean.includes('.m3u8') ? 'Adaptive HLS' : 'MP4'),
        url: clean,
        audioUrl: audioUrl || '',
        bytes: 0,
        headers: {
          ...(sniff.userAgent ? { 'User-Agent': sniff.userAgent } : {}),
          ...(sniff.finalUrl ? { 'Referer': sniff.finalUrl } : {}),
          ...(sniff.cookies ? { 'Cookie': sniff.cookies } : {})
        }
      });
    };

    if (sniff.ogVideo) addStream(sniff.ogVideo, 'Best Video', 'Direct');
    domVideos.forEach(v => addStream(v, v.includes('.m3u8') ? 'Adaptive Stream' : 'HTML5 Video', v.includes('.m3u8') ? 'HLS' : 'MP4'));
    streamsRaw.filter(s => !s.isAudio).forEach(s => addStream(s.url, s.isHls ? 'Best Quality (HLS)' : 'Captured Video', s.isHls ? 'HLS' : 'Direct'));

    const isVert = Boolean(isVerticalDefault || (sniff.videoHeight && sniff.videoWidth && sniff.videoHeight > sniff.videoWidth));
    const bestDirect = streams.find(s => !s.url.includes('.m3u8'))?.url || streams[0]?.url || '';
    return {
      platform: platformLabel,
      isVertical: isVert,
      title: (sniff.title || fallbackTitle || `${platformLabel} Video`).trim(),
      channel: platformLabel,
      duration: sniff.durationSeconds ? formatDuration(sniff.durationSeconds) : '',
      poster: sniff.poster || '',
      streams,
      bestAudio: streams[0] ? { url: streams[0].url, bytes: 0, headers: streams[0].headers } : null,
      previewUrl: bestDirect
    };
  }

  async function resolveReddit(url) {
    let target = url;
    if (/redd\.it/i.test(target) && !/v\.redd\.it/i.test(target)) {
      const red = await nativeFetch(target, { headers: { 'User-Agent': DESKTOP_UA } });
      if (red && red.finalUrl) target = red.finalUrl;
    }
    const cleanJsonUrl = target.split('?')[0].replace(/\/$/, '') + '.json?raw_json=1';
    try {
      const res = await nativeFetch(cleanJsonUrl, { headers: { 'User-Agent': 'android:com.ilovehuman.downbyit:v2.0' } });
      if (res && res.ok && res.text && res.text.trimStart().startsWith('[')) {
        const arr = JSON.parse(res.text);
        const post = arr?.[0]?.data?.children?.[0]?.data;
        const rv = post?.secure_media?.reddit_video || post?.crosspost_parent_list?.[0]?.secure_media?.reddit_video;
        if (rv) {
          const poster = decodeEntities(post?.preview?.images?.[0]?.source?.url || post?.thumbnail || '');
          const baseDash = rv.fallback_url ? decodeEntities(rv.fallback_url) : '';
          const hls = rv.hls_url ? decodeEntities(rv.hls_url) : '';
          let dashAudio = '';
          if (baseDash) {
            dashAudio = baseDash.replace(/DASH_\d+(?:\.mp4)?/i, 'DASH_AUDIO_128.mp4');
          }
          const h = Number(rv.height || 720);
          const w = Number(rv.width || 1280);
          const streams = [];
          if (hls) streams.push({ height: h, fps: 30, label: `${h}p · Muxed HLS`, badge: 'Video + Audio', url: hls, audioUrl: '', bytes: 0, headers: { 'Referer': target } });
          if (baseDash) streams.push({ height: h, fps: 30, label: `${h}p · DASH MP4`, badge: 'HD', url: baseDash, audioUrl: dashAudio, bytes: 0, headers: { 'Referer': target } });
          return {
            platform: 'Reddit',
            isVertical: h > w,
            title: post.title || 'Reddit Video',
            channel: post.subreddit_name_prefixed || 'Reddit',
            duration: formatDuration(rv.duration || 0),
            poster,
            streams,
            bestAudio: dashAudio ? { url: dashAudio, bytes: 0, headers: {} } : (hls ? { url: hls, bytes: 0, headers: {} } : null),
            previewUrl: baseDash
          };
        }
      }
    } catch (_) {}
    const sniff = await nativeSniff(target, { waitMs: 7000 });
    return normalizeSniffResult(sniff, 'Reddit Video', 'Reddit', false);
  }

  async function resolveInstagram(url) {
    const m = url.match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (m) {
      const embedUrl = `https://www.instagram.com/p/${m[1]}/embed/captioned/`;
      try {
        const res = await nativeFetch(embedUrl, { headers: { 'User-Agent': MOBILE_UA } });
        if (res && res.ok && res.text) {
          const vMatch = res.text.match(/"video_url":"([^"]+)"/) || res.text.match(/src="(https:\/\/[^"]*cdninstagram[^"]*\.mp4[^"]*)"/i);
          if (vMatch) {
            const vidUrl = decodeEntities(vMatch[1]);
            const imgMatch = res.text.match(/class="EmbeddedMediaImage"[^>]+src="([^"]+)"/i) || res.text.match(/"display_url":"([^"]+)"/);
            const capMatch = res.text.match(/class="Caption"[^>]*>([\s\S]*?)<\/div>/i);
            const cleanCap = capMatch ? capMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) : '';
            return {
              platform: 'Instagram Reels',
              isVertical: true,
              title: cleanCap || 'Instagram Video',
              channel: 'Instagram',
              duration: '',
              poster: imgMatch ? decodeEntities(imgMatch[1]) : '',
              streams: [{ height: 1080, fps: 30, label: 'Original HD · MP4', badge: 'Reels', url: vidUrl, audioUrl: '', bytes: 0, headers: { 'User-Agent': MOBILE_UA, 'Referer': 'https://www.instagram.com/' } }],
              bestAudio: { url: vidUrl, bytes: 0, headers: { 'User-Agent': MOBILE_UA } },
              previewUrl: vidUrl
            };
          }
        }
      } catch (_) {}
    }
    const sniff = await nativeSniff(url, { waitMs: 8000, userAgent: MOBILE_UA });
    return normalizeSniffResult(sniff, 'Instagram Reel', 'Instagram Reels', true);
  }

  async function resolvePinterest(url) {
    try {
      const res = await nativeFetch(url, { headers: { 'User-Agent': DESKTOP_UA } });
      if (res && res.ok && res.text) {
        const html = res.text;
        const mp4 = html.match(/https?:\/\/v1?\.pinimg\.com\/videos\/[^"'\\]+\.mp4/i)?.[0];
        const m3u8 = html.match(/https?:\/\/v1?\.pinimg\.com\/videos\/[^"'\\]+\.m3u8/i)?.[0];
        if (mp4 || m3u8) {
          const title = pickMeta(html, 'og:title') || 'Pinterest Video';
          const poster = pickMeta(html, 'og:image') || '';
          const streams = [];
          if (mp4) streams.push({ height: 720, fps: 30, label: '720p · MP4', badge: 'HD', url: decodeEntities(mp4), audioUrl: '', bytes: 0, headers: { 'Referer': 'https://www.pinterest.com/' } });
          if (m3u8) streams.push({ height: 720, fps: 30, label: 'HLS Stream', badge: 'HLS', url: decodeEntities(m3u8), audioUrl: '', bytes: 0, headers: { 'Referer': 'https://www.pinterest.com/' } });
          return {
            platform: 'Pinterest',
            isVertical: true,
            title,
            channel: 'Pinterest',
            duration: '',
            poster,
            streams,
            bestAudio: { url: streams[0].url, bytes: 0, headers: streams[0].headers },
            previewUrl: mp4 ? decodeEntities(mp4) : ''
          };
        }
      }
    } catch (_) {}
    const sniff = await nativeSniff(url, { waitMs: 7500 });
    return normalizeSniffResult(sniff, 'Pinterest Pin', 'Pinterest', true);
  }

  async function resolveTikTok(url) {
    try {
      const api = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`;
      const res = await nativeFetch(api, { headers: { 'User-Agent': DESKTOP_UA } });
      if (res && res.ok && res.text) {
        const j = JSON.parse(res.text);
        const d = j && j.data;
        if (d && (d.hdplay || d.play)) {
          const streams = [];
          if (d.hdplay) streams.push({ height: 1080, fps: 30, label: 'HD No-Watermark · MP4', badge: 'HD', url: d.hdplay, audioUrl: '', bytes: Number(d.hd_size || 0), headers: {} });
          if (d.play) streams.push({ height: 720, fps: 30, label: 'Standard No-Watermark · MP4', badge: 'SD', url: d.play, audioUrl: '', bytes: Number(d.size || 0), headers: {} });
          return {
            platform: 'TikTok',
            isVertical: true,
            title: d.title || 'TikTok Video',
            channel: (d.author && (d.author.nickname || d.author.unique_id)) || 'TikTok',
            duration: formatDuration(d.duration || 0),
            poster: d.cover || d.origin_cover || '',
            streams,
            bestAudio: d.music ? { url: d.music, bytes: 0, headers: {} } : { url: streams[0].url, bytes: 0, headers: {} },
            previewUrl: d.play || d.hdplay
          };
        }
      }
    } catch (_) {}
    const sniff = await nativeSniff(url, { waitMs: 8000, userAgent: MOBILE_UA });
    return normalizeSniffResult(sniff, 'TikTok Video', 'TikTok', true);
  }

  async function resolveXTwitter(url) {
    const m = url.match(/(?:x\.com|twitter\.com)\/([^/]+)\/status\/(\d+)/i);
    if (m) {
      try {
        const api = `https://api.fxtwitter.com/${m[1]}/status/${m[2]}`;
        const res = await nativeFetch(api, { headers: { 'User-Agent': DESKTOP_UA } });
        if (res && res.ok && res.text) {
          const j = JSON.parse(res.text);
          const vid = j?.tweet?.media?.videos?.[0];
          if (vid && Array.isArray(vid.formats)) {
            const mp4s = vid.formats.filter(f => f.container === 'mp4' && f.url)
              .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
            if (mp4s.length) {
              const streams = mp4s.map((f, idx) => ({
                height: idx === 0 ? 1080 : (idx === 1 ? 720 : 480),
                fps: 30,
                label: idx === 0 ? 'Best HD · MP4' : (f.bitrate ? `${Math.round(f.bitrate / 1000)} kbps · MP4` : 'SD MP4'),
                badge: idx === 0 ? 'HD' : 'MP4',
                url: f.url,
                audioUrl: '',
                bytes: 0,
                headers: {}
              }));
              return {
                platform: 'X (Twitter)',
                isVertical: (vid.height || 0) > (vid.width || 0),
                title: j.tweet.text || 'X Video',
                channel: `@${m[1]}`,
                duration: formatDuration(vid.duration || 0),
                poster: vid.thumbnail_url || '',
                streams,
                bestAudio: { url: streams[0].url, bytes: 0, headers: {} },
                previewUrl: streams[0].url
              };
            }
          }
        }
      } catch (_) {}
    }
    const sniff = await nativeSniff(url, { waitMs: 7500 });
    return normalizeSniffResult(sniff, 'X Video', 'X (Twitter)', false);
  }

  async function resolveAdultOrBlockedSite(url, siteLabel) {
    const candidates = [url];
    // Include clean regional mirror fallbacks for xHamster when primary domain is blocked on ISP/country
    if (/xhamster/i.test(url)) {
      candidates.push(url.replace(/https?:\/\/(?:www\.|m\.)?xhamster\d*\.[a-z.]+/i, 'https://xhamster.desi'));
      candidates.push(url.replace(/https?:\/\/(?:www\.|m\.)?xhamster\d*\.[a-z.]+/i, 'https://xhamster19.com'));
    }

    for (const candidate of candidates) {
      try {
        const res = await nativeFetch(candidate, {
          headers: {
            'User-Agent': DESKTOP_UA,
            'Cookie': 'age_verified=1; accessAgeDisclaimerPH=1; platform=pc'
          }
        });
        if (!res || !res.ok || !res.text) continue;
        const html = res.text;
        const title = pickMeta(html, 'og:title') || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim() || `${siteLabel} Video`;
        const poster = pickMeta(html, 'og:image') || '';
        const streams = [];
        const seen = new Set();

        // Pornhub mediaDefinitions parser
        const phMatch = html.match(/"mediaDefinitions"\s*:\s*(\[[\s\S]*?\])\s*,/);
        if (phMatch) {
          try {
            const defs = JSON.parse(phMatch[1]);
            for (const d of defs) {
              if (!d || !d.videoUrl || seen.has(d.videoUrl)) continue;
              seen.add(d.videoUrl);
              const q = Array.isArray(d.quality) ? Number(d.quality[0] || 720) : Number(d.quality || 720);
              streams.push({
                height: q || 720,
                fps: 30,
                label: d.format === 'hls' ? `${q || 720}p · HLS` : `${q || 720}p · MP4`,
                badge: d.format === 'hls' ? 'HLS' : 'MP4',
                url: decodeEntities(d.videoUrl),
                audioUrl: '',
                bytes: 0,
                headers: { 'User-Agent': DESKTOP_UA, 'Referer': res.finalUrl || candidate }
              });
            }
          } catch (_) {}
        }

        // xHamster window.initials / xplayerSettings MP4 & HLS extractor
        const xhUrls = html.match(/https?:\/\/[^"'\s\\<>]+(?:\.mp4|\.m3u8)(?:\?[^"'\s\\<>]*)?/gi) || [];
        for (const rawU of xhUrls) {
          const u = decodeEntities(rawU);
          if (seen.has(u) || /preview|thumb|sprite/i.test(u)) continue;
          seen.add(u);
          const qM = u.match(/(2160|1440|1080|720|480|360|240)p/i);
          const h = qM ? Number(qM[1]) : 720;
          streams.push({
            height: h,
            fps: 30,
            label: u.includes('.m3u8') ? `${h}p · HLS` : `${h}p · MP4`,
            badge: u.includes('.m3u8') ? 'HLS' : 'MP4',
            url: u,
            audioUrl: '',
            bytes: 0,
            headers: { 'User-Agent': DESKTOP_UA, 'Referer': res.finalUrl || candidate }
          });
        }

        if (streams.length) {
          streams.sort((a, b) => b.height - a.height);
          return {
            platform: siteLabel,
            isVertical: false,
            title,
            channel: siteLabel,
            duration: '',
            poster,
            streams,
            bestAudio: { url: streams[0].url, bytes: 0, headers: streams[0].headers },
            previewUrl: streams.find(s => !s.url.includes('.m3u8'))?.url || ''
          };
        }
      } catch (_) {}
    }

    // Fallback: Chromium WebView headless media + iframe interceptor
    for (const candidate of candidates) {
      const sniff = await nativeSniff(candidate, { waitMs: 8500, userAgent: MOBILE_UA });
      const parsed = normalizeSniffResult(sniff, `${siteLabel} Video`, siteLabel, false);
      if (parsed.streams.length) return parsed;
    }
    throw new Error(`No stream found on ${siteLabel}; check network/DNS or open in Private tab`);
  }

  async function resolveAnyWebsiteOrEmbed(url) {
    let title = '';
    let poster = '';
    const foundStreams = [];
    const seen = new Set();
    const hostLabel = (() => {
      try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return 'Web Video'; }
    })();

    // Step 1: Fast HTML metadata, JSON-LD, <video>, and embedded <iframe> discovery
    try {
      const res = await nativeFetch(url, { headers: { 'User-Agent': DESKTOP_UA } });
      if (res && res.ok && res.text) {
        const html = res.text;
        title = pickMeta(html, 'og:title') || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
        poster = pickMeta(html, 'og:image') || '';
        const ogVid = pickMeta(html, 'og:video:secure_url') || pickMeta(html, 'og:video:url') || pickMeta(html, 'og:video') || pickMeta(html, 'twitter:player:stream');
        if (ogVid && /\.(mp4|m3u8|mpd|webm|mov)/i.test(ogVid)) {
          seen.add(ogVid);
          foundStreams.push({ height: 1080, fps: 30, label: 'Primary Video', badge: ogVid.includes('.m3u8') ? 'HLS' : 'MP4', url: ogVid, audioUrl: '', bytes: 0, headers: { 'Referer': res.finalUrl || url } });
        }
        const mediaMatches = html.match(/https?:\/\/[^"'\s\\<>]+\.(?:m3u8|mp4|mpd)(?:\?[^"'\s\\<>]*)?/gi) || [];
        for (const rawM of mediaMatches.slice(0, 12)) {
          const mUrl = decodeEntities(rawM);
          if (seen.has(mUrl)) continue;
          seen.add(mUrl);
          foundStreams.push({
            height: 720,
            fps: 30,
            label: mUrl.includes('.m3u8') ? 'Stream (HLS)' : 'Direct MP4',
            badge: mUrl.includes('.m3u8') ? 'HLS' : 'MP4',
            url: mUrl,
            audioUrl: '',
            bytes: 0,
            headers: { 'Referer': res.finalUrl || url }
          });
        }
      }
    } catch (_) {}

    if (foundStreams.length) {
      return {
        platform: hostLabel,
        isVertical: false,
        title: title || `${hostLabel} Video`,
        channel: hostLabel,
        duration: '',
        poster,
        streams: foundStreams,
        bestAudio: { url: foundStreams[0].url, bytes: 0, headers: foundStreams[0].headers },
        previewUrl: foundStreams.find(s => !s.url.includes('.m3u8'))?.url || ''
      };
    }

    // Step 2: Live Chromium WebView interceptor (catches JS-rendered players + nested <iframe> embeds!)
    const sniff = await nativeSniff(url, { waitMs: 8500, userAgent: MOBILE_UA });
    const parsed = normalizeSniffResult(sniff, title || `${hostLabel} Video`, hostLabel, false);
    if (!parsed.streams.length && Array.isArray(sniff.iframes) && sniff.iframes.length) {
      // Inspect first embedded video player iframe cleanly
      const iframeUrl = sniff.iframes.find(u => !/recaptcha|ads|doubleclick|facebook/i.test(u));
      if (iframeUrl) {
        const inner = await nativeSniff(iframeUrl, { waitMs: 7500, userAgent: MOBILE_UA, referer: url });
        const innerParsed = normalizeSniffResult(inner, parsed.title, hostLabel, parsed.isVertical);
        if (innerParsed.streams.length) return innerParsed;
      }
    }
    return parsed;
  }

  async function resolveAnyUrlUnified(rawUrl) {
    const clean = normalizeUrl(rawUrl);
    const ytId = extractYouTubeId(clean);
    if (ytId) {
      return await resolveYouTubeMetadataFast(ytId, /\/shorts\//i.test(clean));
    }
    if (/reddit\.com|redd\.it|v\.redd\.it/i.test(clean)) return await resolveReddit(clean);
    if (/instagram\.com/i.test(clean)) return await resolveInstagram(clean);
    if (/pinterest\.|pin\.it/i.test(clean)) return await resolvePinterest(clean);
    if (/tiktok\.com/i.test(clean)) return await resolveTikTok(clean);
    if (/(?:x|twitter)\.com/i.test(clean)) return await resolveXTwitter(clean);
    if (/pornhub\./i.test(clean)) return await resolveAdultOrBlockedSite(clean, 'Pornhub');
    if (/xhamster/i.test(clean)) return await resolveAdultOrBlockedSite(clean, 'xHamster');
    return await resolveAnyWebsiteOrEmbed(clean);
  }

  /* ===================== ACTIONS & SEARCH ================================== */

  async function runQueryOrUrl(override) {
    const raw = String(override != null ? override : state.query).trim();
    if (!raw) return;

    if (looksLikeUrl(raw)) {
      const cleanUrl = normalizeUrl(raw);
      const ytId = extractYouTubeId(cleanUrl);
      openQualitySheetForUrl(cleanUrl, {
        id: ytId || cleanUrl,
        title: 'Inspecting link…',
        channel: '',
        duration: '',
        thumb: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '',
        url: cleanUrl,
        isVertical: /\/shorts\/|instagram\.com\/reel|tiktok\.com|pinterest\.|pin\.it/i.test(cleanUrl)
      });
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
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(raw)}`;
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
      collectVideos(parsed, out, new Set(), 26);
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

  async function openQualitySheetForUrl(url, seedMeta) {
    const meta = seedMeta || {
      id: url,
      title: 'Inspecting video…',
      channel: '',
      duration: '',
      thumb: '',
      url,
      isVertical: false
    };
    state.sheet = {
      video: { ...meta },
      loading: true,
      resolvingDownload: false,
      showInlinePreview: false,
      previewUrl: '',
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
      const info = await resolveAnyUrlUnified(url);
      if (!state.sheet || state.sheet.video.url !== url) return;
      state.sheet.video.title = info.title || state.sheet.video.title;
      state.sheet.video.channel = info.channel || state.sheet.video.channel;
      state.sheet.video.platform = info.platform || '';
      if (info.duration) state.sheet.video.duration = info.duration;
      if (info.poster) state.sheet.video.thumb = info.poster;
      state.sheet.video.isVertical = Boolean(info.isVertical);
      state.sheet.streams = info.streams || [];
      state.sheet.bestAudio = info.bestAudio || null;
      state.sheet.previewUrl = info.previewUrl || '';
      state.sheet.loading = false;
      if (!state.sheet.streams.length && !state.sheet.bestAudio) {
        state.sheet.error = 'No direct video stream found on this page';
      }
      render();
    } catch (e) {
      if (!state.sheet || state.sheet.video.url !== url) return;
      state.sheet.loading = false;
      state.sheet.error = e.message || 'Could not extract video';
      render();
    }
  }

  function closeSheet() {
    state.sheet = null;
    syncNav();
    render();
  }

  async function triggerSelectedDownload(openInspectSheet) {
    const sh = state.sheet;
    if (!sh || sh.resolvingDownload) return;
    const v = sh.video;

    const chosen = sh.mode === 'audio' ? sh.bestAudio : sh.streams[sh.selectedIdx];
    let targetUrl = (chosen && chosen.url) || v.url;
    let audioUrl = (chosen && chosen.audioUrl) || '';
    let headers = { ...(chosen && chosen.headers ? chosen.headers : {}) };

    // Resolve fresh BotGuard poToken stream URL for YouTube so full downloads never hit 403 > 1MB!
    if (chosen && chosen.ytWatchId) {
      sh.resolvingDownload = true;
      render();
      try {
        const live = await resolveLiveYouTubeStreams(
          chosen.ytWatchId,
          chosen.height || 720,
          sh.mode === 'audio'
        );
        targetUrl = live.url;
        audioUrl = live.audioUrl || '';
        headers = { ...headers, ...(live.headers || {}) };
      } catch (e) {
        if (state.sheet) {
          state.sheet.resolvingDownload = false;
          render();
        }
        toast(e.message || 'YouTube stream unavailable');
        return;
      }
    }

    if (sh.mode === 'audio') {
      const aOpt = AUDIO_OPTIONS[sh.audioIdx] || AUDIO_OPTIONS[0];
      headers['X-DownByIt-Audio-Only'] = '1';
      headers['X-DownByIt-Audio-Ext'] = aOpt.ext;
      headers['X-DownByIt-Quality'] = aOpt.label;
    } else if (chosen) {
      headers['X-DownByIt-Container'] = sh.container;
      headers['X-DownByIt-Quality'] = chosen.label || '';
      if (audioUrl) headers['X-DownByIt-Audio-Url'] = audioUrl;
    }

    closeSheet();
    if (openInspectSheet) {
      window.DownByIt.download(targetUrl, v.title, v.thumb, headers);
    } else {
      window.DownByIt.quickDownload(targetUrl, v.title, v.thumb, headers);
    }
  }

  /* ===================== RENDERERS ========================================= */

  function renderActiveStrip() {
    const active = (state.downloads || []).filter(d => d.status === 'DOWNLOADING' || d.status === 'QUEUED' || d.status === 'MERGING');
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
          <div class="status-title">Extracting video & qualities…</div>
        </div>
      `;
    } else if (sh.error) {
      scrollHtml = `
        <div class="status-card" style="margin-top:0; margin-bottom:14px">
          <div class="status-title">${esc(sh.error)}</div>
          <p class="status-sub">You can still open the link directly in Downloader options.</p>
        </div>
      `;
      footerHtml = `
        <div class="sheet-actions" style="grid-template-columns: 1fr">
          <button class="btn-primary" id="jm-sheet-inspect">Open in Downloader</button>
        </div>
      `;
    } else {
      const previewBox = sh.showInlinePreview && sh.previewUrl ? `
        <div class="sheet-preview-box">
          <video class="sheet-preview-video" src="${esc(sh.previewUrl)}" poster="${esc(v.thumb)}" controls autoplay playsinline></video>
        </div>
      ` : '';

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
                  <div class="q-meta">${esc(s.badge)}${s.audioUrl || s.ytWatchId ? ' · Video + Audio' : ''}</div>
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

      scrollHtml = `${previewBox}${segHtml}${listHtml}`;
      footerHtml = `
        <div class="sheet-actions">
          <button class="btn-secondary" id="jm-sheet-inspect" ${sh.resolvingDownload ? 'disabled' : ''}>Options</button>
          <button class="btn-primary" id="jm-sheet-download" ${sh.resolvingDownload ? 'disabled' : ''}>
            ${sh.resolvingDownload ? 'Preparing stream…' : 'Download'}
          </button>
        </div>
      `;
    }

    return `
      <div class="sheet-backdrop" id="jm-sheet-backdrop">
        <div class="sheet-panel">
          <div class="sheet-handle"></div>
          <div class="sheet-head">
            <img class="sheet-thumb ${v.isVertical ? 'vertical' : ''}" src="${esc(v.thumb)}" alt="" />
            <div style="min-width:0; flex:1">
              <h3 class="sheet-title">${esc(v.title)}</h3>
              <p class="sheet-sub">${esc([v.channel, v.duration].filter(Boolean).join(' · '))}</p>
              <div class="sheet-badges">
                ${v.platform ? `<span class="platform-badge">${esc(v.platform)}</span>` : ''}
                ${sh.previewUrl ? `<button class="preview-toggle-btn" id="jm-toggle-preview">${sh.showInlinePreview ? 'Hide Preview' : 'Preview ▶'}</button>` : ''}
              </div>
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
            placeholder="Search videos or paste any link" value="${esc(state.query)}" />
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

  function applyHostTheme(themeObj) {
    const t = themeObj || (window.DownByIt && window.DownByIt.getTheme ? window.DownByIt.getTheme() : null);
    if (!t) return;
    const mode = t.mode || (t.isDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = t.isDark ? 'dark' : 'light';
  }

  window.__downByItThemeUpdated = (t) => { applyHostTheme(t); };

  window.__downByItHandleUrl = (url) => {
    const clean = String(url || '').trim();
    if (!clean) return;
    state.query = clean;
    runQueryOrUrl(clean);
  };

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
      if (v) openQualitySheetForUrl(v.url, v);
      return;
    }

    if (el.id === 'jm-toggle-preview' && state.sheet) {
      state.sheet.showInlinePreview = !state.sheet.showInlinePreview;
      render();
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
