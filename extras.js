/* CeylonCast Extras: Recently Watched, Live Match Banner & Countdown, Sri Lankan FM Radio + Mini Player */
(function () {
  'use strict';

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function initials(name) {
    return (name || 'FM').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  }
  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
  }
  function blocked(ch) {
    return typeof window.isBlockedChannel === 'function' ? window.isBlockedChannel(ch) : false;
  }

  /* =====================================================
     RECENTLY WATCHED (LOCALSTORAGE, MAX 6)
     ===================================================== */
  const STORAGE_RECENT = 'ceyloncast_recent_v1';
  function getRecentlyWatched() {
    try { return JSON.parse(localStorage.getItem(STORAGE_RECENT) || '[]') || []; } catch { return []; }
  }
  function addRecentlyWatched(ch) {
    if (!ch || !ch.id || !ch.url) return;
    try {
      const list = getRecentlyWatched().filter(r => r.id !== ch.id && r.url !== ch.url);
      list.unshift({ id: ch.id, name: ch.name, category: ch.category || 'TV', url: ch.url, logo: ch.logo || '' });
      localStorage.setItem(STORAGE_RECENT, JSON.stringify(list.slice(0, 6)));
    } catch {}
    renderRecentlyWatched();
  }
  function clearRecentlyWatched() {
    try { localStorage.removeItem(STORAGE_RECENT); } catch {}
    renderRecentlyWatched();
    toast('Recently watched cleared');
  }
  function renderRecentlyWatched() {
    const sec = document.getElementById('recentlyWatchedSection');
    const host = document.getElementById('recentlyWatchedList');
    if (!sec || !host) return;
    const list = getRecentlyWatched().filter(ch => !blocked(ch));
    if (!list.length) { sec.classList.add('hidden'); return; }
    sec.classList.remove('hidden');
    host.innerHTML = list.map(ch => {
      const ini = initials(ch.name);
      const logoHtml = ch.logo
        ? `<img src="${esc(ch.logo)}" alt="" class="w-full h-full object-contain p-1" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');" /><span class="hidden text-xs font-extrabold text-slate-300">${ini}</span>`
        : `<span class="text-xs font-extrabold text-slate-300">${ini}</span>`;
      return `
        <button type="button" data-recent-id="${esc(ch.id)}" class="recent-card shrink-0 w-32 sm:w-36 bg-surface-900 hover:bg-surface-850 border border-slate-800 hover:border-rose-500/50 rounded-xl p-2 flex items-center gap-2 text-left active:scale-95 transition">
          <div class="w-9 h-9 rounded-lg bg-surface-800 border border-slate-700/70 flex items-center justify-center shrink-0 overflow-hidden">${logoHtml}</div>
          <div class="min-w-0">
            <p class="text-[11px] font-bold text-white truncate">${esc(ch.name)}</p>
            <p class="text-[9px] text-slate-400 truncate">${esc(ch.category || 'TV')}</p>
          </div>
        </button>
      `;
    }).join('');
    host.querySelectorAll('.recent-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = list.find(x => x.id === btn.dataset.recentId);
        if (item && typeof window.playChannel === 'function') {
          const pool = typeof channels !== 'undefined' && Array.isArray(channels) ? channels : [];
          window.playChannel(pool.find(c => c.id === item.id) || item);
        }
      });
    });
  }

  /* =====================================================
     AUTO-UPDATING LIVE CRICKET MATCH COUNTDOWN & SCORES
     (Fetches today + next 3 days from ESPN public CORS JSON API;
      automatically advances to the next upcoming match forever!)
     ===================================================== */
  const STORAGE_MATCH = 'ceyloncast_match_v1';
  const STORAGE_AUTO_CACHE = 'ceyloncast_auto_matches_v1';
  const ESPN_CRICKET_API = 'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket';
  const MAJOR_TEAMS_RE = /(sri lanka|india|australia|england|south africa|new zealand|pakistan|west indies|bangladesh|afghanistan|ireland|zimbabwe|scotland|netherlands|world cup|icc|ipl|bbl|psl|lpl|cpl|tour of| in |ashes)/i;
  let matchCountdownTimer = 0;
  let autoRefreshTimer = 0;
  let autoSchedule = { upcoming: [], live: [], fetchedAt: 0 };
  let lastAdvanceFetch = 0;

  function getManualMatchConfig() {
    try { return JSON.parse(localStorage.getItem(STORAGE_MATCH) || 'null') || null; }
    catch { return null; }
  }
  function loadCachedAutoSchedule() {
    try {
      const c = JSON.parse(localStorage.getItem(STORAGE_AUTO_CACHE) || 'null');
      if (c && Array.isArray(c.upcoming) && Array.isArray(c.live)) return c;
    } catch {}
    return { upcoming: [], live: [], fetchedAt: 0 };
  }
  function saveCachedAutoSchedule(sched) {
    try { localStorage.setItem(STORAGE_AUTO_CACHE, JSON.stringify(sched)); } catch {}
  }

  function formatYmdUtc(offsetDays) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  function matchPriority(ev) {
    const text = `${ev.league || ''} ${ev.name || ''} ${ev.shortName || ''}`;
    let p = 0;
    if (/sri lanka|\bsl\b/i.test(text)) p += 100;
    if (/india|\bind\b/i.test(text)) p += 60;
    if (MAJOR_TEAMS_RE.test(text)) p += 40;
    if (/women|-w\b/i.test(text)) p -= 5;
    if (/premier league|world cup|champions|t20i|odi|test/i.test(text)) p += 20;
    return p;
  }

  function normalizeEspnEvent(lg, ev) {
    const comps = Array.isArray(ev.competitors) ? ev.competitors : [];
    const scoreLine = comps
      .filter(c => c && (c.score || c.abbreviation))
      .map(c => c.score ? `${c.abbreviation || c.displayName} ${c.score}` : (c.abbreviation || c.displayName))
      .join(' • ');
    const startMs = ev.date ? new Date(ev.date).getTime() : 0;
    return {
      id: ev.id || `${ev.shortName}-${ev.date}`,
      league: (lg && (lg.shortName || lg.name)) || 'Cricket',
      name: (ev.name || ev.shortName || 'Cricket Match').replace(/\sv\s/g, ' vs '),
      shortName: (ev.shortName || ev.name || '').replace(/\sv\s/g, ' vs '),
      location: ev.location || '',
      summary: ev.summary || '',
      status: ev.status || 'pre', // pre | in | post
      startMs,
      scoreLine,
      priority: matchPriority({ league: lg?.shortName || lg?.name, name: ev.name, shortName: ev.shortName })
    };
  }

  async function refreshAutoMatches(showMsg = false) {
    if (showMsg) toast('Updating cricket schedule...');
    const urls = [
      ESPN_CRICKET_API,
      `${ESPN_CRICKET_API}&dates=${formatYmdUtc(1)}`,
      `${ESPN_CRICKET_API}&dates=${formatYmdUtc(2)}`,
      `${ESPN_CRICKET_API}&dates=${formatYmdUtc(3)}`
    ];
    const seen = new Set();
    const upcoming = [];
    const live = [];
    try {
      const results = await Promise.allSettled(urls.map(u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? r.json() : null)));
      let gotAny = false;
      results.forEach(res => {
        if (res.status !== 'fulfilled' || !res.value?.sports?.[0]?.leagues) return;
        gotAny = true;
        res.value.sports[0].leagues.forEach(lg => {
          (lg.events || []).forEach(ev => {
            const key = ev.id || `${ev.shortName}|${ev.date}`;
            if (seen.has(key)) return;
            seen.add(key);
            const item = normalizeEspnEvent(lg, ev);
            if (!item.startMs || isNaN(item.startMs)) return;
            if (item.status === 'pre') upcoming.push(item);
            else if (item.status === 'in' && !/result|complete|abandon/i.test(item.summary)) live.push(item);
          });
        });
      });
      if (!gotAny) throw new Error('No schedule data');

      upcoming.sort((a, b) => a.startMs - b.startMs || b.priority - a.priority);
      live.sort((a, b) => b.priority - a.priority || b.startMs - a.startMs);
      autoSchedule = { upcoming, live, fetchedAt: Date.now() };
      saveCachedAutoSchedule(autoSchedule);
      renderMatchBannerState();
      if (showMsg) toast(`Updated: ${upcoming.length} upcoming, ${live.length} live`);
    } catch {
      autoSchedule = loadCachedAutoSchedule();
      renderMatchBannerState();
      if (showMsg) toast('Could not reach live schedule API');
    }
  }

  function pickNextUpcomingMatch() {
    const now = Date.now();
    const future = (autoSchedule.upcoming || []).filter(m => m.startMs > now);
    if (!future.length) return null;
    // Prefer a major match starting within the next 36h; otherwise earliest match
    const majorSoon = future.filter(m => m.priority >= 40 && m.startMs - now <= 36 * 3600000);
    if (majorSoon.length) {
      // Pick the earliest Sri Lanka/India match within next 24h if present, else earliest majorSoon
      const slSoon = majorSoon.find(m => m.priority >= 100 && m.startMs - now <= 24 * 3600000);
      return slSoon || majorSoon[0];
    }
    const anyMajor = future.find(m => m.priority >= 40);
    return anyMajor || future[0];
  }

  function formatShortTime(ms) {
    try {
      const d = new Date(ms);
      return d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    } catch { return ''; }
  }

  function renderUpNextStrip(featuredId) {
    const strip = document.getElementById('matchUpNextStrip');
    if (!strip) return;
    const now = Date.now();
    const chips = [];

    // Up to 3 active LIVE matches with scores
    (autoSchedule.live || []).slice(0, 3).forEach(m => {
      const isActualLive = /live|innings|break|tea|lunch|drinks|stumps/i.test(m.summary || 'live');
      const label = m.scoreLine || m.shortName || m.name;
      chips.push(`
        <div class="shrink-0 bg-surface-950/90 border border-rose-500/40 rounded-xl px-2.5 py-1.5 min-w-[165px] max-w-[240px]">
          <div class="flex items-center justify-between gap-2 text-[9px] font-bold">
            <span class="inline-flex items-center gap-1 text-live-500 uppercase"><span class="w-1.5 h-1.5 rounded-full bg-live-500 live-dot"></span>${esc(m.summary || (isActualLive ? 'LIVE' : 'LIVE'))}</span>
            <span class="text-slate-400 truncate">${esc(m.league)}</span>
          </div>
          <p class="text-[11px] font-bold text-white truncate mt-0.5">${esc(label)}</p>
        </div>
      `);
    });

    // Next 3 upcoming matches (excluding the featured countdown match)
    (autoSchedule.upcoming || []).filter(m => m.startMs > now && m.id !== featuredId).slice(0, 4).forEach(m => {
      chips.push(`
        <div class="shrink-0 bg-surface-950/80 border border-slate-700/80 rounded-xl px-2.5 py-1.5 min-w-[155px] max-w-[220px]">
          <div class="flex items-center justify-between gap-2 text-[9px] font-bold">
            <span class="text-amber-300 uppercase">UP NEXT</span>
            <span class="text-slate-400">${esc(formatShortTime(m.startMs))}</span>
          </div>
          <p class="text-[11px] font-bold text-slate-100 truncate mt-0.5">${esc(m.shortName || m.name)}</p>
        </div>
      `);
    });

    if (!chips.length) { strip.classList.add('hidden'); return; }
    strip.classList.remove('hidden');
    strip.innerHTML = chips.join('');
  }

  function renderMatchBannerState() {
    const manual = getManualMatchConfig();
    const titleEl = document.getElementById('matchTitleText');
    const venueEl = document.getElementById('matchVenueText');
    const seriesEl = document.getElementById('matchSeriesText');
    const badgeEl = document.getElementById('matchBadgeText');
    const watchBtn = document.getElementById('matchWatchBtn');
    const cdWrap = document.getElementById('matchCountdownWrap');
    if (!titleEl) return;

    const customStream = manual && /^https?:\/\//i.test(manual.streamUrl || '');
    if (watchBtn) watchBtn.classList.toggle('hidden', !customStream);

    // Determine target match: manual override if saved with manualOverride=true, else auto next upcoming match
    let featured = null;
    if (manual && manual.manualOverride && manual.title) {
      featured = {
        id: 'manual',
        league: manual.badge || 'CRICKET MATCH',
        name: manual.title,
        location: manual.venue || '',
        startMs: manual.startIso ? new Date(manual.startIso).getTime() : 0,
        manual: true
      };
    } else {
      featured = pickNextUpcomingMatch();
    }

    if (!featured) {
      const liveTop = (autoSchedule.live || [])[0];
      if (liveTop) {
        badgeEl.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-live-500 live-dot"></span> LIVE NOW';
        badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-live-500/20 text-live-500 border border-live-500/40';
        seriesEl.textContent = liveTop.league || 'Live Cricket';
        titleEl.textContent = liveTop.scoreLine || liveTop.name;
        venueEl.textContent = liveTop.location || liveTop.summary || '';
      } else {
        badgeEl.textContent = '🏏 CRICKET';
        seriesEl.textContent = 'Auto-Updating Cricket Schedule';
        titleEl.textContent = 'Check Live Cricket Channels Below';
        venueEl.textContent = 'Tap ↻ to refresh schedule';
      }
      cdWrap.classList.add('hidden');
      renderUpNextStrip(null);
      return;
    }

    seriesEl.textContent = featured.league || 'International Cricket';
    titleEl.textContent = featured.name;
    venueEl.textContent = featured.location
      ? `${featured.location}${featured.startMs ? ' • ' + formatShortTime(featured.startMs) : ''}`
      : (featured.startMs ? formatShortTime(featured.startMs) : '');

    renderUpNextStrip(featured.id);

    const diff = featured.startMs ? featured.startMs - Date.now() : -1;
    if (!featured.startMs || isNaN(featured.startMs)) {
      cdWrap.classList.add('hidden');
      badgeEl.textContent = `🏏 ${featured.league || 'MATCH'}`;
      badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40';
      return;
    }

    if (diff <= 0) {
      cdWrap.classList.add('hidden');
      badgeEl.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-live-500 live-dot"></span> LIVE NOW';
      badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-live-500/20 text-live-500 border border-live-500/40';
      // Auto-advance to the NEXT match once this match has started!
      if (!featured.manual && Date.now() - lastAdvanceFetch > 30000) {
        lastAdvanceFetch = Date.now();
        refreshAutoMatches(false);
      }
      return;
    }

    cdWrap.classList.remove('hidden');
    badgeEl.textContent = featured.priority >= 100 ? '🇱🇰 NEXT MATCH' : '⏳ NEXT MATCH';
    badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40';
    document.getElementById('cdDays').textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
    document.getElementById('cdHours').textContent = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
    document.getElementById('cdMins').textContent = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    document.getElementById('cdSecs').textContent = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
  }

  function populateMatchAdminForm() {
    const cfg = getManualMatchConfig() || {};
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    set('matchBadgeInput', cfg.badge);
    set('matchTitleInput', cfg.title);
    set('matchVenueInput', cfg.venue);
    set('matchDateInput', cfg.startIso);
    set('matchStreamInput', cfg.streamUrl);
  }
  function saveMatchBannerConfig() {
    const val = (id) => (document.getElementById(id)?.value || '').trim();
    const cfg = {
      manualOverride: Boolean(val('matchTitleInput')),
      badge: val('matchBadgeInput') || 'CRICKET MATCH',
      title: val('matchTitleInput'),
      venue: val('matchVenueInput'),
      startIso: document.getElementById('matchDateInput')?.value || '',
      streamUrl: val('matchStreamInput')
    };
    try { localStorage.setItem(STORAGE_MATCH, JSON.stringify(cfg)); } catch {}
    renderMatchBannerState();
    if (typeof window.closeModal === 'function') window.closeModal();
    toast('Match banner updated!');
  }
  function resetMatchBannerConfig() {
    try { localStorage.removeItem(STORAGE_MATCH); } catch {}
    populateMatchAdminForm();
    refreshAutoMatches(true);
  }
  function playConfiguredMatchStream() {
    const cfg = getManualMatchConfig();
    if (!cfg || !cfg.streamUrl || !/^https?:\/\//i.test(cfg.streamUrl)) {
      if (typeof window.playChannelById === 'function') window.playChannelById('dd-sports-hd');
      return;
    }
    if (typeof window.playChannel === 'function') {
      window.playChannel({ id: 'featured-match', name: cfg.title || 'Live Match', category: 'Cricket', url: cfg.streamUrl, logo: '' });
    }
  }
  function initLiveMatchBanner() {
    autoSchedule = loadCachedAutoSchedule();
    renderMatchBannerState();
    refreshAutoMatches(false);
    clearInterval(matchCountdownTimer);
    matchCountdownTimer = setInterval(renderMatchBannerState, 1000);
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = setInterval(() => refreshAutoMatches(false), 120000);
  }

  /* =====================================================
     SRI LANKAN FM RADIO + PERSISTENT MINI PLAYER
     ===================================================== */
  const RADIO_STATIONS = [
    { id: 'hiru-fm', name: 'Hiru FM', lang: 'සිංහල', freq: '96.1 / 96.3', url: 'https://radio.lotustechnologieslk.net:2020/stream/hirufmgarden/stream/1/', logo: 'https://image.winudf.com/v2/image1/Y29tLmhpcnVmbS5yZWRyb3NlbWVkaWFfaWNvbl8xNjA0ODM4Njk0XzAyMg/icon.webp?w=280&fakeurl=1&type=.png' },
    { id: 'shaa-fm', name: 'Shaa FM', lang: 'සිංහල', freq: '90.9 / 91.1', url: 'https://radio.lotustechnologieslk.net:2020/stream/shaafmgarden', logo: '' },
    { id: 'sun-fm', name: 'Sun FM', lang: 'English', freq: '98.9 / 98.7', url: 'https://radio.lotustechnologieslk.net:2020/stream/sunfmgarden', logo: 'https://www.sunfm.lk/assets/images/liveradio/logo.png' },
    { id: 'kiss-fm', name: 'Kiss FM', lang: 'English', freq: '96.9', url: 'https://srv02.onlineradio.voaplus.com/kissfm', logo: 'https://kissfm.lk/kisslogo.png' },
    { id: 'ran-fm', name: 'Ran FM', lang: 'සිංහල', freq: '100.5', url: 'https://a3.asurahosting.com/listen/ranfm/radio.mp3', logo: '' },
    { id: 'gold-fm', name: 'Gold FM', lang: 'English', freq: '93.2', url: 'https://radio.lotustechnologieslk.net:2020/stream/goldfmgarden', logo: '' },
    { id: 'siyatha-fm', name: 'Siyatha FM', lang: 'සිංහල', freq: '98.2', url: 'https://srv01.onlineradio.voaplus.com/siyathafm', logo: '' },
    { id: 'neth-fm', name: 'Neth FM', lang: 'සිංහල', freq: '95.0', url: 'https://cp11.serverse.com/proxy/nethfm/stream', logo: 'https://nethfm.lk/radio/NETH%20FM%20Live%20Radio_files/neth1.jpg' },
    { id: 'shakthi-fm', name: 'Shakthi FM', lang: 'தமிழ்', freq: '103.9 / 104.1', url: 'https://mbc.thestreamtech.com:8086/stream', logo: 'https://shakthifm.com/images/logo.webp' },
    { id: 'sooriyan-fm', name: 'Sooriyan FM', lang: 'தமிழ்', freq: '103.4 / 103.6', url: 'https://radio.lotustechnologieslk.net:8006/', logo: '' }
  ];
  let radioLang = 'All';
  let currentRadio = null;
  let radioAudioEl = null;

  function initRadio() {
    radioAudioEl = document.getElementById('radioAudio');
    if (!radioAudioEl) return;
    radioAudioEl.volume = 0.9;
    radioAudioEl.addEventListener('playing', () => {
      const st = document.getElementById('miniRadioStatus');
      if (st) st.textContent = 'Playing Live';
      updateMiniRadioUI();
    });
    radioAudioEl.addEventListener('waiting', () => {
      const st = document.getElementById('miniRadioStatus');
      if (st) st.textContent = 'Buffering...';
    });
    radioAudioEl.addEventListener('error', () => {
      if (!currentRadio) return;
      const st = document.getElementById('miniRadioStatus');
      if (st) st.textContent = 'Stream blocked — tap ↗';
      updateMiniRadioUI();
      toast('Radio blocked by ISP — tap ↗ to open');
    });
    renderRadioLangPills();
    renderRadioGrid();
  }

  function openRadioSection() {
    window.CeylonGames && window.CeylonGames.close();
    document.getElementById('tvViewWrapper')?.classList.add('hidden');
    document.getElementById('radioSection')?.classList.remove('hidden');
    document.getElementById('radioNavBtn')?.classList.add('bg-emerald-500', 'text-black', 'border-emerald-400');
    document.getElementById('radioNavBtn')?.classList.remove('bg-surface-850', 'text-emerald-300', 'border-emerald-500/40');
    document.getElementById('nav-Radio')?.classList.add('text-emerald-400');
    document.getElementById('nav-Radio')?.classList.remove('text-slate-400');
    renderRadioGrid();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function closeRadioSection() {
    document.getElementById('radioSection')?.classList.add('hidden');
    document.getElementById('tvViewWrapper')?.classList.remove('hidden');
    document.getElementById('radioNavBtn')?.classList.remove('bg-emerald-500', 'text-black', 'border-emerald-400');
    document.getElementById('radioNavBtn')?.classList.add('bg-surface-850', 'text-emerald-300', 'border-emerald-500/40');
    document.getElementById('nav-Radio')?.classList.remove('text-emerald-400');
    document.getElementById('nav-Radio')?.classList.add('text-slate-400');
  }
  function toggleRadioSection() {
    const sec = document.getElementById('radioSection');
    if (sec && sec.classList.contains('hidden')) openRadioSection();
    else closeRadioSection();
  }
  function setRadioLang(l) {
    radioLang = l;
    renderRadioLangPills();
    renderRadioGrid();
  }
  function renderRadioLangPills() {
    const host = document.getElementById('radioLangPills');
    if (!host) return;
    host.innerHTML = ['All', 'සිංහල', 'English', 'தமிழ்'].map(l => {
      const active = l === radioLang;
      return `<button type="button" data-rlang="${esc(l)}" class="rlang-btn shrink-0 text-xs font-bold px-3.5 py-1.5 rounded-xl border transition ${active ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-surface-900 border-slate-800 text-slate-300'}">${esc(l)}</button>`;
    }).join('');
    host.querySelectorAll('.rlang-btn').forEach(b => b.addEventListener('click', () => setRadioLang(b.dataset.rlang)));
  }
  function renderRadioGrid() {
    const host = document.getElementById('radioGrid');
    if (!host) return;
    const list = RADIO_STATIONS.filter(s => radioLang === 'All' || s.lang === radioLang);
    host.innerHTML = list.map(s => {
      const active = currentRadio && currentRadio.id === s.id;
      const playing = active && radioAudioEl && !radioAudioEl.paused;
      const ini = initials(s.name);
      const logoHtml = s.logo
        ? `<img src="${esc(s.logo)}" alt="${esc(s.name)}" class="w-full h-full object-contain p-1.5" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');" /><span class="hidden text-xl font-black text-emerald-300">${ini}</span>`
        : `<span class="text-xl font-black text-emerald-300">${ini}</span>`;
      return `
        <div class="bg-surface-900 border rounded-2xl p-2.5 flex flex-col gap-2 transition ${active ? 'border-emerald-400/80 bg-emerald-500/5' : 'border-slate-800/90'}">
          <div class="relative w-full h-20 rounded-xl bg-gradient-to-br from-emerald-950/50 via-surface-800 to-surface-950 border border-slate-700/70 flex items-center justify-center overflow-hidden">
            ${logoHtml}
            <span class="absolute top-1.5 left-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-black/70 text-emerald-300 border border-emerald-500/30">${esc(s.lang)}</span>
            ${playing ? `<span class="absolute bottom-1.5 right-1.5 inline-flex items-end gap-0.5 h-3.5 bg-black/70 px-1.5 py-0.5 rounded"><span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span></span>` : ''}
          </div>
          <div class="min-w-0">
            <h3 class="text-xs sm:text-sm font-bold text-white truncate">${esc(s.name)}</h3>
            <p class="text-[10px] text-slate-400 truncate">${esc(s.freq)} FM</p>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <button type="button" onclick="playRadioById('${s.id}')" class="col-span-2 py-2 rounded-xl text-xs font-bold active:scale-95 transition ${playing ? 'bg-emerald-600 text-white' : 'bg-surface-800 hover:bg-emerald-600 text-slate-200 border border-slate-700'}">${playing ? '⏸ Pause' : '▶ Listen'}</button>
            <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" class="py-2 rounded-xl text-xs font-semibold bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/30 text-center">↗</a>
          </div>
        </div>
      `;
    }).join('');
  }
  function pauseRadioIfPlaying() {
    if (currentRadio && radioAudioEl && !radioAudioEl.paused) {
      radioAudioEl.pause();
      updateMiniRadioUI();
      renderRadioGrid();
    }
  }
  function playRadioById(id) {
    const s = RADIO_STATIONS.find(x => x.id === id);
    if (!s || !radioAudioEl) return;
    if (currentRadio && currentRadio.id === s.id && !radioAudioEl.paused) {
      radioAudioEl.pause();
      updateMiniRadioUI();
      renderRadioGrid();
      return;
    }
    const v = document.getElementById('videoPlayer');
    if (v && !v.paused) v.pause();
    currentRadio = s;
    radioAudioEl.src = s.url;
    document.getElementById('miniRadioPlayer')?.classList.remove('hidden');
    const st = document.getElementById('miniRadioStatus');
    if (st) st.textContent = 'Connecting...';
    radioAudioEl.play().catch(() => {
      if (st) st.textContent = 'Tap play or ↗';
      updateMiniRadioUI();
    });
    updateMiniRadioUI();
    renderRadioGrid();
  }
  function toggleRadioPlayPause() {
    if (!currentRadio || !radioAudioEl) return;
    if (radioAudioEl.paused) {
      const v = document.getElementById('videoPlayer');
      if (v && !v.paused) v.pause();
      radioAudioEl.play().catch(() => toast('Tap ↗ to open stream directly'));
    } else {
      radioAudioEl.pause();
    }
    updateMiniRadioUI();
    renderRadioGrid();
  }
  function setRadioVolume(v) { if (radioAudioEl) radioAudioEl.volume = Number(v); }
  function stopRadio() {
    if (radioAudioEl) { radioAudioEl.pause(); radioAudioEl.removeAttribute('src'); }
    currentRadio = null;
    document.getElementById('miniRadioPlayer')?.classList.add('hidden');
    renderRadioGrid();
  }
  function updateMiniRadioUI() {
    if (!currentRadio || !radioAudioEl) return;
    document.getElementById('miniRadioName').textContent = `${currentRadio.name} (${currentRadio.freq})`;
    document.getElementById('miniRadioDirectLink').href = currentRadio.url;
    const playBtn = document.getElementById('miniRadioPlayBtn');
    const eq = document.getElementById('miniRadioEq');
    const icon = document.getElementById('miniRadioIcon');
    const paused = radioAudioEl.paused;
    if (playBtn) playBtn.textContent = paused ? '▶' : '⏸';
    if (eq) eq.classList.toggle('eq-paused', paused);
    if (icon) {
      icon.innerHTML = currentRadio.logo
        ? `<img src="${esc(currentRadio.logo)}" alt="" class="w-full h-full object-contain p-1" onerror="this.style.display='none'; this.parentElement.textContent='${initials(currentRadio.name)}';" />`
        : initials(currentRadio.name);
    }
    const st = document.getElementById('miniRadioStatus');
    if (paused && st && st.textContent === 'Playing Live') st.textContent = 'Paused';
  }

  // Expose globals for inline handlers in index.html
  Object.assign(window, {
    addRecentlyWatched,
    clearRecentlyWatched,
    renderRecentlyWatched,
    populateMatchAdminForm,
    saveMatchBannerConfig,
    resetMatchBannerConfig,
    playConfiguredMatchStream,
    initLiveMatchBanner,
    refreshAutoMatches,
    openRadioSection,
    closeRadioSection,
    toggleRadioSection,
    playRadioById,
    toggleRadioPlayPause,
    setRadioVolume,
    stopRadio,
    pauseRadioIfPlaying
  });

  window.addEventListener('DOMContentLoaded', () => {
    renderRecentlyWatched();
    initLiveMatchBanner();
    initRadio();
  });
})();
