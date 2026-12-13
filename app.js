(() => {
  'use strict';

  /* ============================================================================
   * jubilant-memory v2.1.0 — Media Search & Stream (DownByIt Add-On)
   * - Inline YouTube Search + Shorts/Reels Vertical & 16:9 Video Previews
   * - YouTube BotGuard PoToken (pot=) stream extraction via Chromium WebView
   * - 530+ Supported Video Platforms Registry (sites.js) + Embedded Catcher
   * - Verified Instagram Reels (oEmbed + kkinstagram CDN + Sniff), TikTok,
   *   Reddit, Pinterest, X/Twitter, Vimeo, Dailymotion, Streamable, Redgifs,
   *   Facebook/Threads, Pornhub, xHamster, XVideos, SpankBang & <iframe> Player Grabber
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
  const BOT_UA = 'TelegramBot (like TwitterBot)';

  const INVIDIOUS_INSTANCES = [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://yewtu.be'
  ];

  const ICONS = {
    search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
    paste: '<svg viewBox="0 0 24 24"><path d="M19 2h-4.18C14.4.84 13.3 0 12 0c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'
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
    sheet: null,
    sitesModal: null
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
    const canBack = Boolean(state.sheet || state.sitesModal || state.query || state.results.length);
    if (window.DownByIt && window.DownByIt.setDockVisible) {
      window.DownByIt.setDockVisible(!state.sheet && !state.sitesModal);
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
      singleSource: Boolean(isShortUrl),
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
    const basePath = target.split('?')[0].replace(/\/$/, '');
    const jsonEndpoints = [
      `${basePath}.json?raw_json=1`,
      `${basePath.replace(/\/\/(?:www\.)?reddit\.com/i, '//old.reddit.com')}.json?raw_json=1`
    ];
    for (const cleanJsonUrl of jsonEndpoints) {
      try {
        const res = await nativeFetch(cleanJsonUrl, { headers: { 'User-Agent': DESKTOP_UA } });
        if (res && res.ok && res.text && res.text.trimStart().startsWith('[')) {
          const arr = JSON.parse(res.text);
          const post = arr?.[0]?.data?.children?.[0]?.data;
          const rv = post?.secure_media?.reddit_video || post?.crosspost_parent_list?.[0]?.secure_media?.reddit_video;
          if (rv) {
            const poster = decodeEntities(post?.preview?.images?.[0]?.source?.url || post?.thumbnail || '');
            const baseDash = rv.fallback_url ? decodeEntities(rv.fallback_url) : '';
            const hls = rv.hls_url ? decodeEntities(rv.hls_url) : '';
            const dashAudio = baseDash ? baseDash.replace(/DASH_\d+(?:\.mp4)?/i, 'DASH_AUDIO_128.mp4') : '';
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
              previewUrl: baseDash || hls
            };
          }
        }
      } catch (_) {}
    }
    const rxUrl = target.replace(/\/\/(?:www\.|old\.|new\.)?reddit\.com/i, '//rxddit.com');
    const sniff = await nativeSniff(rxUrl !== target ? rxUrl : target, { waitMs: 4800, userAgent: MOBILE_UA });
    const parsed = normalizeSniffResult(sniff, 'Reddit Video', 'Reddit', false);
    parsed.singleSource = true;
    return parsed;
  }

  async function resolveInstagram(url) {
    const cleanShare = url.split('?')[0].replace(/\/$/, '') + '/';
    const codeMatch = url.match(/instagram\.com\/(?:reel|reels|p|tv|share\/reel)\/([A-Za-z0-9_-]+)/i);
    const kindMatch = url.match(/instagram\.com\/(reel|reels|p|tv)\//i);
    const shortcode = codeMatch ? codeMatch[1] : null;
    const pathKind = kindMatch ? (kindMatch[1].toLowerCase() === 'reels' ? 'reel' : kindMatch[1].toLowerCase()) : 'reel';

    let oeTitle = '';
    let oeAuthor = 'Instagram';
    let oeThumb = '';
    const oePromise = (async () => {
      try {
        const oe = await nativeFetch(`https://www.instagram.com/api/v1/oembed/?url=${encodeURIComponent(cleanShare)}`, {
          headers: { 'User-Agent': DESKTOP_UA }
        });
        if (oe && oe.ok && oe.text && oe.text.trimStart().startsWith('{')) {
          const j = JSON.parse(oe.text);
          oeTitle = j.title || '';
          oeAuthor = j.author_name ? `@${j.author_name}` : 'Instagram';
          oeThumb = j.thumbnail_url || '';
        }
      } catch (_) {}
    })();

    const mirrorPromise = (async () => {
      if (!shortcode) return null;
      const mirrorCandidates = [
        `https://www.kkinstagram.com/${pathKind}/${shortcode}/`,
        `https://d.kkinstagram.com/${pathKind}/${shortcode}/`
      ];
      for (const mUrl of mirrorCandidates) {
        try {
          const res = await nativeFetch(mUrl, { headers: { 'User-Agent': BOT_UA } });
          if (res && res.finalUrl && (res.contentType?.startsWith('video/') || /\.mp4\b/i.test(res.finalUrl) || /cdninstagram\.com/i.test(res.finalUrl))) {
            return {
              url: res.finalUrl,
              bytes: Number(res.contentLength || 0) > 0 ? Number(res.contentLength) : 0
            };
          }
          if (res && res.ok && res.text) {
            const ogV = pickMeta(res.text, 'og:video:secure_url') || pickMeta(res.text, 'og:video:url') || pickMeta(res.text, 'og:video');
            if (ogV && /^https?:/i.test(ogV)) return { url: ogV, bytes: 0 };
          }
        } catch (_) {}
      }
      return null;
    })();

    const [, directVid] = await Promise.all([oePromise, mirrorPromise]);

    if (directVid && directVid.url) {
      const cleanTitle = oeTitle ? oeTitle.replace(/\s+/g, ' ').trim().slice(0, 120) : `Instagram ${pathKind === 'reel' ? 'Reel' : 'Video'}`;
      return {
        platform: 'Instagram Reels',
        singleSource: true,
        isVertical: pathKind === 'reel' || true,
        title: cleanTitle,
        channel: oeAuthor,
        duration: '',
        poster: oeThumb,
        streams: [{
          height: 1080,
          fps: 30,
          label: 'Original Quality · MP4',
          badge: pathKind === 'reel' ? 'Reels Original' : 'Direct HD',
          url: directVid.url,
          audioUrl: '',
          bytes: directVid.bytes,
          headers: { 'User-Agent': DESKTOP_UA }
        }],
        bestAudio: { url: directVid.url, bytes: directVid.bytes, headers: { 'User-Agent': DESKTOP_UA } },
        previewUrl: directVid.url
      };
    }

    if (shortcode) {
      try {
        const res = await nativeFetch(`https://www.instagram.com/p/${shortcode}/embed/captioned/`, { headers: { 'User-Agent': MOBILE_UA } });
        if (res && res.ok && res.text) {
          const vMatch = res.text.match(/"video_url":"([^"]+)"/) || res.text.match(/src="(https:\/\/[^"]*cdninstagram[^"]*\.mp4[^"]*)"/i);
          if (vMatch) {
            const vidUrl = decodeEntities(vMatch[1]);
            const imgMatch = res.text.match(/class="EmbeddedMediaImage"[^>]+src="([^"]+)"/i) || res.text.match(/"display_url":"([^"]+)"/);
            return {
              platform: 'Instagram Reels',
              singleSource: true,
              isVertical: true,
              title: oeTitle || 'Instagram Reel',
              channel: oeAuthor,
              duration: '',
              poster: oeThumb || (imgMatch ? decodeEntities(imgMatch[1]) : ''),
              streams: [{ height: 1080, fps: 30, label: 'Original Quality · MP4', badge: 'Reels Original', url: vidUrl, audioUrl: '', bytes: 0, headers: { 'User-Agent': MOBILE_UA, 'Referer': 'https://www.instagram.com/' } }],
              bestAudio: { url: vidUrl, bytes: 0, headers: { 'User-Agent': MOBILE_UA } },
              previewUrl: vidUrl
            };
          }
        }
      } catch (_) {}
    }

    const sniff = await nativeSniff(url, { waitMs: 5200, userAgent: MOBILE_UA });
    if (!sniff.poster && oeThumb) sniff.poster = oeThumb;
    if ((!sniff.title || /instagram/i.test(sniff.title)) && oeTitle) sniff.title = oeTitle;
    const parsed = normalizeSniffResult(sniff, oeTitle || 'Instagram Reel', 'Instagram Reels', true);
    parsed.singleSource = true;
    return parsed;
  }

  async function resolvePinterest(url) {
    try {
      const res = await nativeFetch(url, { headers: { 'User-Agent': DESKTOP_UA } });
      if (res && res.ok && res.text) {
        const html = res.text;
        const mp4s = html.match(/https?:\/\/v1?\.pinimg\.com\/videos\/[^"'\\\s<>]+\.mp4/gi) || [];
        const m3u8 = html.match(/https?:\/\/v1?\.pinimg\.com\/videos\/[^"'\\\s<>]+\.m3u8/i)?.[0];
        const title = pickMeta(html, 'og:title') || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim() || 'Pinterest Video';
        const poster = pickMeta(html, 'og:image') || '';
        const uniq = Array.from(new Set(mp4s.map(decodeEntities)));
        if (uniq.length || m3u8) {
          const streams = uniq.map(u => {
            const h = /1080/i.test(u) ? 1080 : (/720/i.test(u) ? 720 : 480);
            return { height: h, fps: 30, label: `${h}p · MP4`, badge: h >= 720 ? 'HD' : 'MP4', url: u, audioUrl: '', bytes: 0, headers: { 'Referer': 'https://www.pinterest.com/' } };
          }).sort((a, b) => b.height - a.height);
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
            previewUrl: streams.find(s => !s.url.includes('.m3u8'))?.url || ''
          };
        }
      }
    } catch (_) {}
    const sniff = await nativeSniff(url, { waitMs: 7500, userAgent: MOBILE_UA });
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
    const m = url.match(/(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com)\/([^/]+)\/status\/(\d+)/i);
    if (m) {
      for (const apiBase of ['https://api.fxtwitter.com', 'https://api.vxtwitter.com']) {
        try {
          const res = await nativeFetch(`${apiBase}/${m[1]}/status/${m[2]}`, { headers: { 'User-Agent': DESKTOP_UA } });
          if (res && res.ok && res.text) {
            const j = JSON.parse(res.text);
            const vid = j?.tweet?.media?.videos?.[0];
            if (vid && Array.isArray(vid.formats) && vid.formats.length) {
              const mp4s = vid.formats.filter(f => (f.container === 'mp4' || /\.mp4/i.test(f.url)) && f.url)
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
            } else if (Array.isArray(j?.media_extended)) {
              const v = j.media_extended.find(x => x.type === 'video' && x.url);
              if (v) {
                const streams = [{ height: 720, fps: 30, label: 'HD · MP4', badge: 'MP4', url: v.url, audioUrl: '', bytes: 0, headers: {} }];
                return {
                  platform: 'X (Twitter)',
                  isVertical: (v.size?.height || 0) > (v.size?.width || 0),
                  title: j.text || 'X Video',
                  channel: `@${m[1]}`,
                  duration: formatDuration((v.duration_millis || 0) / 1000),
                  poster: v.thumbnail_url || '',
                  streams,
                  bestAudio: { url: v.url, bytes: 0, headers: {} },
                  previewUrl: v.url
                };
              }
            }
          }
        } catch (_) {}
      }
    }
    const sniff = await nativeSniff(url, { waitMs: 7500, userAgent: MOBILE_UA });
    return normalizeSniffResult(sniff, 'X Video', 'X (Twitter)', false);
  }

  async function resolveVimeo(url) {
    const idM = url.match(/vimeo\.com\/(?:video\/|channels\/[^/]+\/|)?(\d+)/i);
    if (idM) {
      try {
        const res = await nativeFetch(`https://player.vimeo.com/video/${idM[1]}/config`, { headers: { 'Referer': 'https://vimeo.com/' } });
        if (res && res.ok && res.text && res.text.trimStart().startsWith('{')) {
          const j = JSON.parse(res.text);
          const prog = Array.isArray(j?.request?.files?.progressive) ? j.request.files.progressive : [];
          const streams = prog.sort((a, b) => (b.height || 0) - (a.height || 0)).map(p => ({
            height: Number(p.height || 720),
            fps: Number(p.fps || 30),
            label: `${p.quality || p.height + 'p'} · MP4`,
            badge: (p.height || 0) >= 1080 ? 'Full HD' : 'MP4',
            url: p.url,
            audioUrl: '',
            bytes: 0,
            headers: { 'Referer': 'https://vimeo.com/' }
          }));
          const hlsCdns = j?.request?.files?.hls?.cdns;
          const defCdn = hlsCdns && (hlsCdns[j?.request?.files?.hls?.default_cdn] || Object.values(hlsCdns)[0]);
          if (defCdn?.url) streams.push({ height: 1080, fps: 30, label: 'Adaptive HLS', badge: 'HLS', url: defCdn.url, audioUrl: '', bytes: 0, headers: { 'Referer': 'https://vimeo.com/' } });
          if (streams.length) {
            return {
              platform: 'Vimeo',
              isVertical: (j?.video?.height || 0) > (j?.video?.width || 0),
              title: j?.video?.title || 'Vimeo Video',
              channel: j?.video?.owner?.name || 'Vimeo',
              duration: formatDuration(j?.video?.duration || 0),
              poster: j?.video?.thumbs?.['1280'] || j?.video?.thumbs?.['640'] || j?.video?.thumbs?.base || '',
              streams,
              bestAudio: { url: streams[0].url, bytes: 0, headers: streams[0].headers },
              previewUrl: prog[0]?.url || streams[0].url
            };
          }
        }
      } catch (_) {}
    }
    const sniff = await nativeSniff(url, { waitMs: 7500, userAgent: MOBILE_UA });
    return normalizeSniffResult(sniff, 'Vimeo Video', 'Vimeo', false);
  }

  async function resolveDailymotion(url) {
    const idM = url.match(/(?:dailymotion\.com\/(?:video|embed\/video)|dai\.ly)\/([a-zA-Z0-9]+)/i);
    if (idM) {
      try {
        const res = await nativeFetch(`https://www.dailymotion.com/player/metadata/video/${idM[1]}`, { headers: { 'User-Agent': DESKTOP_UA } });
        if (res && res.ok && res.text && res.text.trimStart().startsWith('{')) {
          const j = JSON.parse(res.text);
          const streams = [];
          const qObj = j?.qualities || {};
          for (const key of Object.keys(qObj)) {
            const list = Array.isArray(qObj[key]) ? qObj[key] : [];
            for (const s of list) {
              if (!s?.url) continue;
              const h = key === 'auto' ? 720 : (parseInt(key, 10) || 720);
              streams.push({
                height: h,
                fps: 30,
                label: key === 'auto' ? 'Auto Adaptive · HLS' : `${h}p · ${s.type?.includes('mpegURL') ? 'HLS' : 'MP4'}`,
                badge: s.type?.includes('mpegURL') ? 'HLS' : 'MP4',
                url: s.url,
                audioUrl: '',
                bytes: 0,
                headers: { 'Referer': 'https://www.dailymotion.com/' }
              });
            }
          }
          if (streams.length) {
            streams.sort((a, b) => b.height - a.height);
            return {
              platform: 'Dailymotion',
              isVertical: false,
              title: j.title || 'Dailymotion Video',
              channel: j?.owner?.screenname || 'Dailymotion',
              duration: formatDuration(j.duration || 0),
              poster: j.poster_url || j?.posters?.['720'] || j?.posters?.['480'] || '',
              streams,
              bestAudio: { url: streams[0].url, bytes: 0, headers: streams[0].headers },
              previewUrl: streams.find(s => !s.url.includes('.m3u8'))?.url || ''
            };
          }
        }
      } catch (_) {}
    }
    const sniff = await nativeSniff(url, { waitMs: 7500, userAgent: MOBILE_UA });
    return normalizeSniffResult(sniff, 'Dailymotion Video', 'Dailymotion', false);
  }

  async function resolveStreamable(url) {
    const idM = url.match(/streamable\.com\/(?:e\/)?([a-zA-Z0-9]+)/i);
    if (idM) {
      try {
        const res = await nativeFetch(`https://api.streamable.com/videos/${idM[1]}`, { headers: { 'User-Agent': DESKTOP_UA } });
        if (res && res.ok && res.text && res.text.trimStart().startsWith('{')) {
          const j = JSON.parse(res.text);
          const files = j?.files || {};
          const streams = [];
          for (const k of Object.keys(files)) {
            const f = files[k];
            if (!f?.url) continue;
            const u = f.url.startsWith('//') ? `https:${f.url}` : f.url;
            streams.push({
              height: Number(f.height || 720),
              fps: 30,
              label: `${f.height || 720}p · MP4`,
              badge: k === 'mp4' ? 'HD' : 'MP4',
              url: u,
              audioUrl: '',
              bytes: Number(f.size || 0),
              headers: {}
            });
          }
          if (streams.length) {
            streams.sort((a, b) => b.height - a.height);
            const thumb = j.thumbnail_url ? (j.thumbnail_url.startsWith('//') ? `https:${j.thumbnail_url}` : j.thumbnail_url) : '';
            return {
              platform: 'Streamable',
              isVertical: false,
              title: j.title || 'Streamable Clip',
              channel: 'Streamable',
              duration: formatDuration(streams[0].duration || j.duration || 0),
              poster: thumb,
              streams,
              bestAudio: { url: streams[0].url, bytes: streams[0].bytes, headers: {} },
              previewUrl: streams[0].url
            };
          }
        }
      } catch (_) {}
    }
    const sniff = await nativeSniff(url, { waitMs: 7000 });
    return normalizeSniffResult(sniff, 'Streamable Clip', 'Streamable', false);
  }

  async function resolveRedgifs(url) {
    const idM = url.match(/redgifs\.com\/(?:watch|ifr)\/([a-zA-Z0-9]+)/i);
    if (idM) {
      try {
        const tokRes = await nativeFetch('https://api.redgifs.com/v2/auth/temporary', { headers: { 'User-Agent': DESKTOP_UA } });
        const tok = tokRes?.ok && tokRes.text ? JSON.parse(tokRes.text)?.token : '';
        if (tok) {
          const gifRes = await nativeFetch(`https://api.redgifs.com/v2/gifs/${idM[1].toLowerCase()}`, {
            headers: { 'User-Agent': DESKTOP_UA, 'Authorization': `Bearer ${tok}` }
          });
          if (gifRes?.ok && gifRes.text) {
            const g = JSON.parse(gifRes.text)?.gif;
            if (g?.urls) {
              const streams = [];
              if (g.urls.hd) streams.push({ height: 1080, fps: 30, label: 'HD · MP4', badge: 'HD', url: g.urls.hd, audioUrl: '', bytes: 0, headers: {} });
              if (g.urls.sd) streams.push({ height: 480, fps: 30, label: 'SD · MP4', badge: 'SD', url: g.urls.sd, audioUrl: '', bytes: 0, headers: {} });
              if (streams.length) {
                return {
                  platform: 'Redgifs',
                  isVertical: (g.height || 0) > (g.width || 0),
                  title: g.tags?.slice(0, 4).join(' · ') || 'Redgifs Clip',
                  channel: g.userName || 'Redgifs',
                  duration: formatDuration(g.duration || 0),
                  poster: g.urls.poster || g.urls.thumbnail || '',
                  streams,
                  bestAudio: { url: streams[0].url, bytes: 0, headers: {} },
                  previewUrl: streams[0].url
                };
              }
            }
          }
        }
      } catch (_) {}
    }
    const sniff = await nativeSniff(url, { waitMs: 7500, userAgent: MOBILE_UA });
    return normalizeSniffResult(sniff, 'Redgifs Clip', 'Redgifs', true);
  }

  async function resolveAdultOrBlockedSite(url, siteLabel) {
    const candidates = [url];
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

        // XVideos / XNXX html5player setter extraction
        const xvMatches = [
          { re: /html5player\.setVideoUrlHigh\(['"]([^'"]+)['"]\)/i, h: 1080, badge: 'HD' },
          { re: /html5player\.setVideoHLS\(['"]([^'"]+)['"]\)/i, h: 720, badge: 'HLS' },
          { re: /html5player\.setVideoUrlLow\(['"]([^'"]+)['"]\)/i, h: 360, badge: 'SD' }
        ];
        for (const item of xvMatches) {
          const xm = html.match(item.re);
          if (xm && xm[1] && !seen.has(xm[1])) {
            seen.add(xm[1]);
            streams.push({
              height: item.h,
              fps: 30,
              label: `${item.h}p · ${item.badge}`,
              badge: item.badge,
              url: decodeEntities(xm[1]),
              audioUrl: '',
              bytes: 0,
              headers: { 'User-Agent': DESKTOP_UA, 'Referer': res.finalUrl || candidate }
            });
          }
        }

        // General .mp4 / .m3u8 scanner (xHamster initials, SpankBang stream_data, etc.)
        const xhUrls = html.match(/https?:\/\/[^"'\s\\<>]+(?:\.mp4|\.m3u8)(?:\?[^"'\s\\<>]*)?/gi) || [];
        for (const rawU of xhUrls) {
          const u = decodeEntities(rawU);
          if (seen.has(u) || /preview|thumb|sprite/i.test(u)) continue;
          seen.add(u);
          const qM = u.match(/(2160|1440|1080|720|480|360|240)p?/i);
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

    for (const candidate of candidates) {
      const sniff = await nativeSniff(candidate, { waitMs: 9000, userAgent: MOBILE_UA });
      const parsed = normalizeSniffResult(sniff, `${siteLabel} Video`, siteLabel, false);
      if (parsed.streams.length) return parsed;
    }
    throw new Error(`No stream found on ${siteLabel}; check network/DNS or open in Private tab`);
  }

  async function resolveAnyWebsiteOrEmbed(url, siteProfile) {
    let title = '';
    let poster = '';
    const foundStreams = [];
    const seen = new Set();
    const hostLabel = siteProfile?.name || (() => {
      try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return 'Web Video'; }
    })();
    const isVertical = Boolean(siteProfile?.vertical);

    // Step 1: HTML metadata, JSON-LD VideoObject, <video>, and direct media scanner
    try {
      const res = await nativeFetch(url, { headers: { 'User-Agent': DESKTOP_UA } });
      if (res && res.ok && res.text) {
        const html = res.text;
        title = pickMeta(html, 'og:title') || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
        poster = pickMeta(html, 'og:image') || pickMeta(html, 'twitter:image') || '';
        const ogVid = pickMeta(html, 'og:video:secure_url') || pickMeta(html, 'og:video:url') || pickMeta(html, 'og:video') || pickMeta(html, 'twitter:player:stream');
        if (ogVid && /\.(mp4|m3u8|mpd|webm|mov)/i.test(ogVid)) {
          seen.add(ogVid);
          foundStreams.push({ height: 1080, fps: 30, label: 'Primary Video', badge: ogVid.includes('.m3u8') ? 'HLS' : 'MP4', url: ogVid, audioUrl: '', bytes: 0, headers: { 'Referer': res.finalUrl || url } });
        }
        // JSON-LD VideoObject extractor
        const jsonLds = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
        for (const tag of jsonLds) {
          const cM = tag.match(/"contentUrl"\s*:\s*"([^"]+)"/i);
          if (cM && cM[1] && /^https?:/i.test(cM[1]) && !seen.has(cM[1])) {
            seen.add(cM[1]);
            foundStreams.push({ height: 1080, fps: 30, label: 'HD · Direct', badge: 'MP4', url: decodeEntities(cM[1]), audioUrl: '', bytes: 0, headers: { 'Referer': res.finalUrl || url } });
          }
          if (!poster) {
            const tM = tag.match(/"thumbnailUrl"\s*:\s*(?:\[\s*)?"([^"]+)"/i);
            if (tM && tM[1]) poster = decodeEntities(tM[1]);
          }
        }
        const mediaMatches = html.match(/https?:\/\/[^"'\s\\<>]+\.(?:m3u8|mp4|mpd)(?:\?[^"'\s\\<>]*)?/gi) || [];
        for (const rawM of mediaMatches.slice(0, 16)) {
          const mUrl = decodeEntities(rawM);
          if (seen.has(mUrl) || /sprite|preview|thumb/i.test(mUrl)) continue;
          seen.add(mUrl);
          const qM = mUrl.match(/(2160|1440|1080|720|480|360)p?/i);
          const h = qM ? Number(qM[1]) : 720;
          foundStreams.push({
            height: h,
            fps: 30,
            label: mUrl.includes('.m3u8') ? `${h}p · HLS` : `${h}p · MP4`,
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
      foundStreams.sort((a, b) => b.height - a.height);
      return {
        platform: hostLabel,
        isVertical,
        title: title || `${hostLabel} Video`,
        channel: hostLabel,
        duration: '',
        poster,
        streams: foundStreams,
        bestAudio: { url: foundStreams[0].url, bytes: 0, headers: foundStreams[0].headers },
        previewUrl: foundStreams.find(s => !s.url.includes('.m3u8'))?.url || ''
      };
    }

    // Step 2: Live Chromium WebView interceptor + recursive embedded <iframe> catcher (2 hops)
    const sniff = await nativeSniff(url, { waitMs: 4800, userAgent: MOBILE_UA });
    const parsed = normalizeSniffResult(sniff, title || `${hostLabel} Video`, hostLabel, isVertical);
    if (parsed.streams.length) return parsed;

    if (Array.isArray(sniff.iframes) && sniff.iframes.length) {
      for (const iframeUrl of sniff.iframes.filter(u => !/recaptcha|ads|doubleclick|googlesyndication/i.test(u)).slice(0, 2)) {
        const inner = await nativeSniff(iframeUrl, { waitMs: 4500, userAgent: MOBILE_UA, referer: url });
        const innerParsed = normalizeSniffResult(inner, parsed.title || title || `${hostLabel} Video`, hostLabel, isVertical);
        if (!innerParsed.poster && (parsed.poster || poster)) innerParsed.poster = parsed.poster || poster;
        if (innerParsed.streams.length) return innerParsed;
      }
    }
    return parsed;
  }

  async function resolveWithCompanionPlugin(url, siteProfile) {
    if (!(window.DownByIt && window.DownByIt.engine && window.DownByIt.engine.isAvailable())) return null;
    try {
      const res = await window.DownByIt.engine.inspect(url);
      if (!res || !res.ok || !Array.isArray(res.formats) || !res.formats.length) return null;
      const streams = [];
      const byH = new Map();
      const audioOnlyFmts = [];
      for (const f of res.formats) {
        if (f.vcodec === 'none' && f.acodec !== 'none') {
          audioOnlyFmts.push(f);
          continue;
        }
        if (!f.vcodec || f.vcodec === 'none') continue;
        const h = Number(f.height || 0) || 720;
        const prev = byH.get(h);
        const score = (f.ext === 'mp4' ? 5000 : 0) + (f.acodec && f.acodec !== 'none' ? 2000 : 0) + (f.tbr || 0);
        if (!prev || score > prev._score) {
          const directMuxed = f.acodec && f.acodec !== 'none';
          byH.set(h, {
            height: h,
            fps: Number(f.fps || 30),
            label: `${h}p${(f.fps || 0) >= 50 ? f.fps : ''} · MP4`,
            badge: h >= 2160 ? '4K' : (h >= 1440 ? '2K' : (h >= 1080 ? 'Full HD' : (h >= 720 ? 'HD' : 'SD'))),
            url: directMuxed ? f.url : url,
            audioUrl: '',
            bytes: Number(f.fileSize || 0),
            headers: directMuxed ? {} : { 'X-DownByIt-Use-Plugin': '1', 'X-DownByIt-Format': String(f.formatId || '') },
            _score: score
          });
        }
      }
      const list = Array.from(byH.values()).sort((a, b) => b.height - a.height);
      if (!list.length && res.formats[0]?.url) {
        list.push({
          height: 1080, fps: 30, label: 'Original Quality · MP4', badge: 'yt-dlp',
          url: res.formats[0].url, audioUrl: '', bytes: Number(res.formats[0].fileSize || 0),
          headers: { 'X-DownByIt-Use-Plugin': '1' }
        });
      }
      const isSingleMode = Boolean(siteProfile && (siteProfile.extractor === 'instagram' || siteProfile.extractor === 'tiktok' || siteProfile.extractor === 'reddit' || siteProfile.extractor === 'pinterest' || /\/shorts\//i.test(url)));
      const bestAud = audioOnlyFmts.sort((a, b) => (b.abr || 0) - (a.abr || 0))[0];
      return {
        platform: siteProfile?.name || res.extractor || 'Media Engine',
        singleSource: isSingleMode || list.length <= 1,
        isVertical: Boolean(siteProfile?.vertical || /\/shorts\//i.test(url)),
        title: res.title || siteProfile?.name || 'Video',
        channel: res.uploader || siteProfile?.name || '',
        duration: formatDuration(res.durationSeconds || 0),
        poster: res.thumbnail || '',
        streams: isSingleMode && list.length > 1 ? [list[0]] : list,
        bestAudio: { url: bestAud ? bestAud.url : url, bytes: Number(bestAud?.fileSize || 0), headers: { 'X-DownByIt-Use-Plugin': '1' } },
        previewUrl: list.find(s => !String(s.url).includes('.m3u8') && String(s.url) !== url)?.url || ''
      };
    } catch (_) { return null; }
  }

  async function resolveAnyUrlUnified(rawUrl) {
    const clean = normalizeUrl(rawUrl);
    const ytId = extractYouTubeId(clean);
    const profile = typeof window.lookupSiteProfile === 'function' ? window.lookupSiteProfile(clean) : null;
    const ext = profile ? profile.extractor : '';

    // Fast path for native direct API sites first; fall back seamlessly to installed Companion yt-dlp plugin!
    try {
      if (ytId) {
        const fastYt = await resolveYouTubeMetadataFast(ytId, /\/shorts\//i.test(clean));
        if (fastYt && fastYt.streams.length) return fastYt;
      }
      if (ext === 'instagram' || /instagram\.com|instagr\.am/i.test(clean)) {
        const ig = await resolveInstagram(clean);
        if (ig && ig.streams.length) return ig;
      } else if (ext === 'tiktok' || /tiktok\.com/i.test(clean)) {
        const tt = await resolveTikTok(clean);
        if (tt && tt.streams.length) { tt.singleSource = true; return tt; }
      } else if (ext === 'reddit' || /reddit\.com|redd\.it|v\.redd\.it|rxddit\.com/i.test(clean)) {
        const rd = await resolveReddit(clean);
        if (rd && rd.streams.length) { rd.singleSource = true; rd.streams = [rd.streams[0]]; return rd; }
      } else if (ext === 'pinterest' || /pinterest\.|pin\.it/i.test(clean)) {
        const pn = await resolvePinterest(clean);
        if (pn && pn.streams.length) { pn.singleSource = true; pn.streams = [pn.streams[0]]; return pn; }
      } else if (ext === 'xtwitter' || /(?:x|twitter|fxtwitter|vxtwitter)\.com/i.test(clean)) {
        const xw = await resolveXTwitter(clean);
        if (xw && xw.streams.length) return xw;
      } else if (ext === 'vimeo' || /vimeo\.com/i.test(clean)) {
        const vm = await resolveVimeo(clean);
        if (vm && vm.streams.length) return vm;
      } else if (ext === 'dailymotion' || /dailymotion\.com|dai\.ly/i.test(clean)) {
        const dm = await resolveDailymotion(clean);
        if (dm && dm.streams.length) return dm;
      } else if (ext === 'streamable' || /streamable\.com/i.test(clean)) {
        const sm = await resolveStreamable(clean);
        if (sm && sm.streams.length) { sm.singleSource = true; return sm; }
      } else if (ext === 'redgifs' || /redgifs\.com/i.test(clean)) {
        const rg = await resolveRedgifs(clean);
        if (rg && rg.streams.length) { rg.singleSource = true; return rg; }
      }
    } catch (_) {}

    // Try installed external yt-dlp + FFmpeg plugin if available for tricky/18+/unsupported sites!
    const pluginRes = await resolveWithCompanionPlugin(clean, profile);
    if (pluginRes) return pluginRes;

    if (ext === 'adult' || profile?.cat === 'adult' || /pornhub|xhamster|xvideos|xnxx|spankbang|redtube|youporn/i.test(clean)) {
      return await resolveAdultOrBlockedSite(clean, profile?.name || 'Video Stream');
    }
    return await resolveAnyWebsiteOrEmbed(clean, profile);
  }

  /* ===================== ACTIONS & SEARCH ================================== */

  async function runQueryOrUrl(override) {
    const raw = String(override != null ? override : state.query).trim();
    if (!raw) return;

    if (looksLikeUrl(raw)) {
      const cleanUrl = normalizeUrl(raw);
      const ytId = extractYouTubeId(cleanUrl);
      const prof = typeof window.lookupSiteProfile === 'function' ? window.lookupSiteProfile(cleanUrl) : null;
      openQualitySheetForUrl(cleanUrl, {
        id: ytId || cleanUrl,
        platform: ytId ? (/\/shorts\//i.test(cleanUrl) ? 'YouTube Shorts' : 'YouTube') : (prof?.name || ''),
        title: prof?.name ? `Loading ${prof.name}…` : 'Inspecting link…',
        channel: prof?.domain || '',
        duration: '',
        thumb: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '',
        url: cleanUrl,
        isVertical: Boolean(prof?.vertical || /\/shorts\/|instagram\.com\/reel|tiktok\.com|pinterest\.|pin\.it/i.test(cleanUrl))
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
      state.sheet.singleSource = Boolean(info.singleSource);
      state.sheet.bestAudio = info.bestAudio || null;
      state.sheet.previewUrl = info.previewUrl || '';
      state.sheet.loading = false;
      if (!state.sheet.streams.length && !state.sheet.bestAudio) {
        state.sheet.error = 'No direct video stream found';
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
      const deps = window.DownByIt && window.DownByIt.runtime ? window.DownByIt.runtime.getDependencies() : [];
      const missingEngine = deps.find(d => !d.installed);
      scrollHtml = `
        <div class="status-card" style="margin-top:0; margin-bottom:14px">
          <div class="status-title">${esc(sh.error)}</div>
          <p class="status-sub">${missingEngine ? 'Install the optional yt-dlp + FFmpeg engine for login/protected links.' : 'Try retrying or verify the post is public.'}</p>
        </div>
      `;
      footerHtml = `
        <div class="sheet-actions" style="${missingEngine ? '' : 'grid-template-columns: 1fr'}">
          ${missingEngine ? `<button class="btn-secondary" id="jm-install-engine" data-dep-id="${esc(missingEngine.id)}">Get Engine</button>` : ''}
          <button class="btn-primary" id="jm-retry-extract">Retry</button>
        </div>
      `;
    } else {
      const previewBox = sh.showInlinePreview && sh.previewUrl ? `
        <div class="sheet-preview-box ${v.isVertical ? 'vertical' : ''}">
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
        if (sh.singleSource && sh.streams.length === 1) {
          const s = sh.streams[0];
          listHtml = containerPills + `
            <div class="quality-list">
              <div class="quality-row selected">
                <div>
                  <div class="q-main">${esc(s.label)}</div>
                  <div class="q-meta">${esc(s.badge)}${s.audioUrl || s.ytWatchId ? ' · Video + Audio' : ''}</div>
                </div>
                <div class="q-size">${esc(formatBytes(s.bytes))}</div>
              </div>
            </div>
          `;
        } else {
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
        }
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

    const thumbVisualHtml = v.thumb
      ? `<img class="sheet-thumb ${v.isVertical ? 'vertical' : ''}" src="${esc(v.thumb)}" alt="" />`
      : (sh.previewUrl
        ? `<video class="sheet-thumb ${v.isVertical ? 'vertical' : ''}" src="${esc(sh.previewUrl)}#t=0.5" muted playsinline preload="metadata"></video>`
        : `<div class="sheet-thumb ${v.isVertical ? 'vertical' : ''}"></div>`);

    return `
      <div class="sheet-backdrop" id="jm-sheet-backdrop">
        <div class="sheet-panel">
          <div class="sheet-handle"></div>
          <div class="sheet-head">
            <button class="thumb-wrap-sheet" id="${sh.previewUrl ? 'jm-toggle-preview' : ''}" type="button" style="padding:0">
              ${thumbVisualHtml}
              ${sh.previewUrl && !sh.showInlinePreview ? `<span class="thumb-play-overlay">${ICONS.play}</span>` : ''}
            </button>
            <div style="min-width:0; flex:1">
              <h3 class="sheet-title">${esc(v.title)}</h3>
              <p class="sheet-sub">${esc([v.channel, v.duration].filter(Boolean).join(' · '))}</p>
              <div class="sheet-badges">
                ${v.platform ? `<span class="platform-badge">${esc(v.platform)}</span>` : ''}
                ${sh.previewUrl ? `<button class="preview-toggle-btn" id="jm-toggle-preview-btn">${sh.showInlinePreview ? 'Hide Preview' : 'Preview ▶'}</button>` : ''}
              </div>
            </div>
          </div>
          <div class="sheet-scroll-body">${scrollHtml}</div>
          ${footerHtml}
        </div>
      </div>
    `;
  }

  function renderSitesModal() {
    const sm = state.sitesModal;
    if (!sm) return '';
    const allSites = Array.isArray(window.DOWNBYIT_VIDEO_SITES) ? window.DOWNBYIT_VIDEO_SITES : [];
    const q = (sm.query || '').trim().toLowerCase();
    const cat = sm.cat || 'all';
    const cats = [
      ['all', 'All'],
      ['social', 'Social & Reels'],
      ['video', 'Video & Shorts'],
      ['live', 'Live & Gaming'],
      ['audio', 'Audio'],
      ['news', 'News & Sports'],
      ['asian', 'Anime & Asia'],
      ['cloud', 'Cloud & Embeds'],
      ['adult', '18+ Hosts']
    ];
    const filtered = allSites.filter(s => {
      if (cat !== 'all' && s.cat !== cat) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.domain.toLowerCase().includes(q);
    });
    const visible = filtered.slice(0, 120);

    return `
      <div class="sheet-backdrop" id="jm-sites-backdrop">
        <div class="sheet-panel">
          <div class="sheet-handle"></div>
          <div class="sheet-head" style="margin-bottom:10px; justify-content:space-between">
            <div>
              <h3 class="sheet-title">Supported Platforms</h3>
              <p class="sheet-sub">${allSites.length} built-in extractors + universal embedded player sniffer</p>
            </div>
            <button class="fmt-pill" id="jm-close-sites">Done</button>
          </div>
          <input id="jm-sites-filter" class="sites-modal-search" type="search" placeholder="Filter Instagram, TikTok, Vimeo, Pornhub…" value="${esc(sm.query || '')}" />
          <div class="sites-cat-strip">
            ${cats.map(([id, label]) => `<button class="fmt-pill ${cat === id ? 'active' : ''}" data-site-cat="${id}">${label}</button>`).join('')}
          </div>
          <div class="sheet-scroll-body">
            <div class="sites-grid">
              ${visible.map(s => `
                <div class="site-card">
                  <div class="site-card-name">${esc(s.name)}</div>
                  <div class="site-card-domain">${esc(s.domain)}</div>
                </div>
              `).join('')}
            </div>
            ${filtered.length > 120 ? `<p class="status-sub" style="text-align:center; margin-top:12px">Showing 120 of ${filtered.length} matching hosts — type to narrow</p>` : ''}
          </div>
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

    const totalSites = Array.isArray(window.DOWNBYIT_VIDEO_SITES) ? window.DOWNBYIT_VIDEO_SITES.length : 0;
    const runtimeDeps = window.DownByIt && window.DownByIt.runtime ? window.DownByIt.runtime.getDependencies() : [];
    const missingDep = runtimeDeps.find(d => !d.installed);
    const discoverHtml = !state.results.length && !state.searching ? `
      <div class="section-head"><span class="section-label">Discover</span></div>
      <div class="chip-strip">
        ${totalSites ? `<button class="chip accent-chip" id="jm-open-sites">${totalSites}+ Platforms</button>` : ''}
        ${missingDep ? `<button class="chip accent-chip" id="jm-install-engine" data-dep-id="${esc(missingDep.id)}">Get yt-dlp + FFmpeg</button>` : ''}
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
      ${renderSitesModal()}
    `;

    const input = document.getElementById('jm-q-input');
    if (input) {
      input.addEventListener('input', (e) => { state.query = e.target.value; });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); runQueryOrUrl(); }
      });
    }
    const sitesFilter = document.getElementById('jm-sites-filter');
    if (sitesFilter) {
      sitesFilter.addEventListener('input', (e) => {
        if (!state.sitesModal) return;
        state.sitesModal.query = e.target.value;
        const modalHost = document.getElementById('jm-sites-backdrop');
        if (modalHost) {
          const prevFocusPos = e.target.selectionStart || e.target.value.length;
          render();
          const nf = document.getElementById('jm-sites-filter');
          if (nf) { nf.focus(); try { nf.setSelectionRange(prevFocusPos, prevFocusPos); } catch (_) {} }
        }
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
  window.__downByItApplyTheme = (t) => { applyHostTheme(t); };

  window.__downByItHandleUrl = (url) => {
    const clean = String(url || '').trim();
    if (!clean) return;
    state.sitesModal = null;
    state.query = clean;
    runQueryOrUrl(clean);
  };

  window.__downByItNavigate = (route) => {
    state.route = route || '#/search';
    syncNav();
    render();
  };

  window.__downByItReselect = () => {
    if (state.sitesModal) { state.sitesModal = null; syncNav(); render(); return; }
    if (state.sheet) { closeSheet(); return; }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.__downByItBack = () => {
    if (state.sitesModal) { state.sitesModal = null; syncNav(); render(); return; }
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
    if (e.target && e.target.id === 'jm-sites-backdrop') {
      state.sitesModal = null;
      syncNav();
      render();
      return;
    }

    const el = e.target.closest('button, [data-open-video], [data-jump-downloads]');
    if (!el) return;

    if (el.id === 'jm-open-sites') {
      state.sitesModal = { query: '', cat: 'all' };
      syncNav();
      render();
      return;
    }
    if (el.id === 'jm-close-sites') {
      state.sitesModal = null;
      syncNav();
      render();
      return;
    }
    if (el.dataset.siteCat && state.sitesModal) {
      state.sitesModal.cat = el.dataset.siteCat;
      render();
      return;
    }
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

    if ((el.id === 'jm-toggle-preview' || el.id === 'jm-toggle-preview-btn') && state.sheet) {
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
    if (el.id === 'jm-retry-extract' && state.sheet) {
      openQualitySheetForUrl(state.sheet.video.url, state.sheet.video);
      return;
    }
    if (el.id === 'jm-install-engine') {
      const depId = el.dataset.depId || 'ytdlp-ffmpeg-engine';
      if (window.DownByIt && window.DownByIt.runtime) {
        window.DownByIt.runtime.installDependency(depId);
        toast('Downloading engine in Settings > Extensions…');
        if (window.DownByIt.openSettings) window.DownByIt.openSettings();
      }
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
