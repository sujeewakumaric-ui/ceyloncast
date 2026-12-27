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
     LIVE MATCH BANNER & COUNTDOWN (#admin -> Match)
     ===================================================== */
  const STORAGE_MATCH = 'ceyloncast_match_v1';
  const DEFAULT_MATCH = {
    badge: 'CRICKET LIVE HUB',
    title: 'Sri Lanka vs India — International Cricket',
    venue: 'Watch on Cricket Gold / DD Sports HD or set time in #admin → Match',
    startIso: '',
    streamUrl: ''
  };
  let matchCountdownTimer = 0;
  function getMatchConfig() {
    try { return { ...DEFAULT_MATCH, ...(JSON.parse(localStorage.getItem(STORAGE_MATCH) || 'null') || {}) }; }
    catch { return { ...DEFAULT_MATCH }; }
  }
  function populateMatchAdminForm() {
    const cfg = getMatchConfig();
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
      badge: val('matchBadgeInput') || 'CRICKET MATCH',
      title: val('matchTitleInput') || DEFAULT_MATCH.title,
      venue: val('matchVenueInput'),
      startIso: document.getElementById('matchDateInput')?.value || '',
      streamUrl: val('matchStreamInput')
    };
    try { localStorage.setItem(STORAGE_MATCH, JSON.stringify(cfg)); } catch {}
    initLiveMatchBanner();
    if (typeof window.closeModal === 'function') window.closeModal();
    toast('Match banner updated!');
  }
  function resetMatchBannerConfig() {
    try { localStorage.removeItem(STORAGE_MATCH); } catch {}
    populateMatchAdminForm();
    initLiveMatchBanner();
    toast('Match banner reset');
  }
  function playConfiguredMatchStream() {
    const cfg = getMatchConfig();
    if (!cfg.streamUrl || !/^https?:\/\//i.test(cfg.streamUrl)) {
      if (typeof window.playChannelById === 'function') window.playChannelById('dd-sports-hd');
      return;
    }
    if (typeof window.playChannel === 'function') {
      window.playChannel({ id: 'featured-match', name: cfg.title || 'Live Match', category: 'Cricket', url: cfg.streamUrl, logo: '' });
    }
  }
  function initLiveMatchBanner() {
    const cfg = getMatchConfig();
    const titleEl = document.getElementById('matchTitleText');
    const venueEl = document.getElementById('matchVenueText');
    const badgeEl = document.getElementById('matchBadgeText');
    const watchBtn = document.getElementById('matchWatchBtn');
    const cdWrap = document.getElementById('matchCountdownWrap');
    if (!titleEl) return;
    titleEl.textContent = cfg.title || DEFAULT_MATCH.title;
    venueEl.textContent = cfg.venue || '';
    if (watchBtn) watchBtn.classList.toggle('hidden', !/^https?:\/\//i.test(cfg.streamUrl || ''));

    clearInterval(matchCountdownTimer);
    function tick() {
      const target = cfg.startIso ? new Date(cfg.startIso).getTime() : 0;
      if (!target || isNaN(target)) {
        cdWrap.classList.add('hidden');
        badgeEl.textContent = `🏏 ${cfg.badge || 'MATCH'}`;
        badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40';
        return;
      }
      const diff = target - Date.now();
      if (diff <= 0) {
        cdWrap.classList.add('hidden');
        badgeEl.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-live-500 live-dot"></span> LIVE NOW';
        badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-live-500/20 text-live-500 border border-live-500/40';
        return;
      }
      cdWrap.classList.remove('hidden');
      badgeEl.textContent = `⏳ ${cfg.badge || 'UPCOMING'}`;
      badgeEl.className = 'inline-flex items-center gap-1 text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40';
      document.getElementById('cdDays').textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
      document.getElementById('cdHours').textContent = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
      document.getElementById('cdMins').textContent = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      document.getElementById('cdSecs').textContent = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    }
    tick();
    matchCountdownTimer = setInterval(tick, 1000);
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
