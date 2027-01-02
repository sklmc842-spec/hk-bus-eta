/* ==========================================================================
   HK ETA · Main Application Controller (Zero Build Step PWA)
   ========================================================================== */

(() => {
  const DATA = window.HK_DATA;
  const API = window.HK_API;

  const STORAGE_KEYS = {
    lang: 'hk_eta_lang_v1',
    theme: 'hk_eta_theme_v1',
    pins: 'hk_eta_pins_v1',
    anchor: 'hk_eta_anchor_v1',
    pattern80m: 'hk_eta_80m_pattern_v1'
  };

  const REFRESH_INTERVAL_SEC = 30;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 15.5; // ~97.39

  // ---- Application State ----
  const state = {
    lang: loadStorage(STORAGE_KEYS.lang, 'zh'),
    theme: loadStorage(STORAGE_KEYS.theme, detectSystemTheme()),
    activeTab: 'from_home', // 'from_home' | 'going_home' | 'nearby' | 'saved'
    pins: loadPins(),
    // GMB 80M Core state
    gmb80mEtas: {}, // { [stopSeq]: Array<Eta> }
    gmb80mGeneratedAt: null,
    gmb80mLastSeenGps: {}, // { [stopSeq]: { clock, timestampMs, seenAtMs } }
    gmb80mAnalysis: null,
    gmb80mPattern: load80mPattern(),
    gmb80mCloudPattern: null,
    gmb80mPatternOpen: false,
    gmb80mPatternDayType: isWeekendNow() ? 'weekend' : 'weekday',
    gmb80mLoading: true,
    gmb80mFocusSeq: 1, // 1 = Parc Palais (leaving), 4 = Jordan Stn (going home)
    gmb80mLoopExpanded: true,
    // Pinned cards ETA map: { [pinId]: Array<Eta> } + live upstream bus location map
    pinEtas: {},
    pinBusPos: {}, // { [pinId]: { lastPassedSeq, lastStopTc, lastStopEn, stopsAway, atTerminus } }
    pinLoading: true,
    // Weather
    weather: null,
    weatherDrawerOpen: false,
    // Smart Catch compare drawer
    compareOpen: false,
    // Location (Live phone GPS or manual anchor fallback)
    gpsMode: 'anchor', // 'gps' | 'anchor'
    anchorId: loadStorage(STORAGE_KEYS.anchor, 'parc'),
    userCoords: { ...DATA.ANCHORS[loadStorage(STORAGE_KEYS.anchor, 'parc')] || DATA.ANCHORS.parc },
    // Refresh loop
    countdown: REFRESH_INTERVAL_SEC,
    lastUpdatedTime: null,
    isRefreshing: false,
    // Search
    searchQuery: '',
    searchResults: [],
    searchLoading: false,
    searchToken: 0,
    // Go To Destination Finder
    goToSelectedHubId: 'tst',
    goToCustomQuery: '',
    goToHub: null,
    goToOptions: [],
    goToExpandedId: null,
    goToLoading: false,
    goToToken: 0,
    // Modal state
    modalRoute: null,
    modalDirections: [],
    modalActiveDirIdx: 0,
    modalStops: [],
    modalSelectedKey: null,
    modalStopsEtas: {},
    modalLiveBuses: [], // Array<{ lastPassedSeq, atTerminus, nextSeq, etaToNext }>
    modalUpstreamBus: null, // Closest upstream live GPS bus for currently selected stop
    modalLoading: false
  };

  // ---- Persistence Helpers ----
  function detectSystemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function loadStorage(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore storage errors
    }
  }

  function loadPins() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.pins);
      if (!raw) return cloneDefaultPins();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : cloneDefaultPins();
    } catch {
      return cloneDefaultPins();
    }
  }

  function savePins() {
    try {
      localStorage.setItem(STORAGE_KEYS.pins, JSON.stringify(state.pins));
    } catch {
      // ignore
    }
  }

  function cloneDefaultPins() {
    return JSON.parse(JSON.stringify(DATA.DEFAULT_PINS));
  }

  function isWeekendNow() {
    const day = new Date().getDay();
    return day === 0 || day === 6;
  }

  function load80mPattern() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.pattern80m);
      if (!raw) return { weekday: {}, weekend: {}, lastLogAt: 0, totalSamples: 0 };
      const parsed = JSON.parse(raw);
      return {
        weekday: parsed.weekday || {},
        weekend: parsed.weekend || {},
        lastLogAt: parsed.lastLogAt || 0,
        totalSamples: parsed.totalSamples || 0
      };
    } catch {
      return { weekday: {}, weekend: {}, lastLogAt: 0, totalSamples: 0 };
    }
  }

  function save80mPattern() {
    try {
      localStorage.setItem(STORAGE_KEYS.pattern80m, JSON.stringify(state.gmb80mPattern));
    } catch {
      // ignore storage failures
    }
  }

  async function loadCloud80mPattern() {
    if (!/^https?:/.test(window.location.protocol)) return;
    try {
      const res = await fetch('./data/80m-pattern.json', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json && (json.weekday || json.weekend)) {
        state.gmb80mCloudPattern = json;
        renderGmb80mHero();
      }
    } catch {
      // Optional static file — gracefully ignore if unavailable
    }
  }

  function getMerged80mPattern(dayType) {
    const localBuckets = (state.gmb80mPattern && state.gmb80mPattern[dayType]) || {};
    const cloudBuckets = (state.gmb80mCloudPattern && state.gmb80mCloudPattern[dayType]) || {};
    const merged = {};
    for (let h = 7; h <= 21; h++) {
      const k = String(h);
      const l = localBuckets[k];
      const c = cloudBuckets[k];
      if (!l && !c) continue;
      merged[k] = {
        samples: (l?.samples || 0) + (c?.samples || 0),
        twoCount: (l?.twoCount || 0) + (c?.twoCount || 0),
        oneCount: (l?.oneCount || 0) + (c?.oneCount || 0),
        gapSum: (l?.gapSum || 0) + (c?.gapSum || 0),
        gapCount: (l?.gapCount || 0) + (c?.gapCount || 0)
      };
    }
    const totalSamples =
      (state.gmb80mPattern?.totalSamples || 0) + (state.gmb80mCloudPattern?.totalSamples || 0);
    return { buckets: merged, totalSamples };
  }

  // ---- GMB 80M Intelligence: Live Loop Radar, Fleet Count (1 vs 2 Buses) & Anti-Disappear Cushion ----
  function updateGmb80mLastSeen(etasBySeq) {
    const now = Date.now();
    for (let seq = 1; seq <= 7; seq++) {
      const list = etasBySeq[seq] || [];
      const firstGps = list.find((e) => e.isGps);
      if (firstGps && firstGps.timestampMs) {
        state.gmb80mLastSeenGps[seq] = {
          clock: firstGps.clock,
          timestampMs: firstGps.timestampMs,
          seenAtMs: now
        };
      }
    }
  }

  function getCushionedGpsForStop(seq) {
    const list = state.gmb80mEtas[seq] || [];
    const hasLiveNow = list.some((e) => e.isGps);
    if (hasLiveNow) return null;

    const prev = state.gmb80mLastSeenGps[seq];
    if (!prev) return null;

    const now = Date.now();
    const ageMs = now - prev.seenAtMs;
    const estRemainingMin = Math.round((prev.timestampMs - now) / 60000);
    // Keep cushion alive for up to 3 min after dropout, while predicted bus hasn't passed by >2 min
    if (ageMs <= 3 * 60 * 1000 && estRemainingMin >= -2 && estRemainingMin <= 20) {
      return {
        clock: prev.clock,
        estMin: Math.max(0, estRemainingMin)
      };
    }
    return null;
  }

  function analyzeGmb80mLoop(etasBySeq) {
    const stops = DATA.GMB_80M.stops;
    const liveBuses = [];
    let maxGpsAtSingleStop = 0;
    let prevFirstGpsMin = null;

    // 1) Detect distinct active GPS vehicles along stops 1..7 via wavefront resets + simultaneous GPS count
    for (let seq = 1; seq <= 7; seq++) {
      const list = etasBySeq[seq] || [];
      const gpsList = list.filter((e) => e.isGps && typeof e.min === 'number');
      if (gpsList.length > maxGpsAtSingleStop) {
        maxGpsAtSingleStop = gpsList.length;
      }

      if (gpsList.length > 0) {
        const firstMin = gpsList[0].min;
        const isNewWave = prevFirstGpsMin === null || firstMin < prevFirstGpsMin;
        if (isNewWave && firstMin <= 15) {
          liveBuses.push({
            fromSeq: seq > 1 ? seq - 1 : 7,
            toSeq: seq,
            etaToNext: firstMin
          });
        }
        prevFirstGpsMin = firstMin;
      } else {
        prevFirstGpsMin = null;
      }
    }

    // 2) Estimate observed headway gap between 1st and 2nd departure across stops
    const gaps = [];
    for (let seq = 1; seq <= 7; seq++) {
      const list = etasBySeq[seq] || [];
      if (list.length >= 2 && typeof list[0].min === 'number' && typeof list[1].min === 'number') {
        const g = list[1].min - list[0].min;
        if (g >= 4 && g <= 25) gaps.push(g);
      }
    }
    const observedGapMin = gaps.length
      ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
      : null;

    // 3) Check returning bus live GPS ETA to Stop 7 (Parc Palais) — cascade from Stops 7 -> 6 -> 5 -> 4
    const stop7Gps = (etasBySeq[7] || []).find((e) => e.isGps);
    const stop6Gps = (etasBySeq[6] || []).find((e) => e.isGps);
    const stop5Gps = (etasBySeq[5] || []).find((e) => e.isGps);
    const stop4Gps = (etasBySeq[4] || []).find((e) => e.isGps);

    const etaReturnParc = stop7Gps
      ? stop7Gps.min
      : stop6Gps
      ? stop6Gps.min + 2
      : stop5Gps
      ? stop5Gps.min + 4
      : stop4Gps
      ? stop4Gps.min + 7
      : null;
    // Estimate turnaround departure from Stop 1 Parc Palais (~2 min boarding/turnaround)
    const estNextDepFromParc = etaReturnParc != null ? etaReturnParc + 2 : null;

    const detectedCount = Math.max(liveBuses.length, maxGpsAtSingleStop);
    let fleetMode = 'scheduled'; // 'two_live' | 'one_live' | 'two_gap' | 'one_gap' | 'scheduled'
    if (detectedCount >= 2) {
      fleetMode = 'two_live';
    } else if (detectedCount === 1) {
      fleetMode = observedGapMin != null && observedGapMin <= 11 ? 'two_gap' : 'one_live';
    } else if (observedGapMin != null) {
      fleetMode = observedGapMin <= 12 ? 'two_gap' : 'one_gap';
    }

    // Feed staleness check (in minutes)
    let staleMinutes = 0;
    if (state.gmb80mGeneratedAt) {
      const diffMin = Math.floor((Date.now() - new Date(state.gmb80mGeneratedAt).getTime()) / 60000);
      if (!Number.isNaN(diffMin) && diffMin >= 2) staleMinutes = diffMin;
    }

    return {
      liveBuses,
      detectedCount,
      observedGapMin,
      fleetMode,
      etaReturnParc,
      estNextDepFromParc,
      etaToJordan: stop4Gps ? stop4Gps.min : null,
      staleMinutes,
      stops
    };
  }

  function record80mPatternObservation(analysis) {
    if (!analysis) return;
    const now = new Date();
    const hour = now.getHours();
    // Only log during 80M operating window (07:00 - 22:00)
    if (hour < 7 || hour > 21) return;
    // Only log when we have real GPS or headway signal, rate-limited to once per 5 min
    if (analysis.detectedCount === 0 && analysis.observedGapMin == null) return;
    if (Date.now() - state.gmb80mPattern.lastLogAt < 5 * 60 * 1000) return;

    const dayKey = isWeekendNow() ? 'weekend' : 'weekday';
    const hourKey = String(hour);
    const bucket = state.gmb80mPattern[dayKey][hourKey] || {
      samples: 0,
      twoCount: 0,
      oneCount: 0,
      gapSum: 0,
      gapCount: 0
    };

    const isTwo = analysis.fleetMode === 'two_live' || analysis.fleetMode === 'two_gap';
    bucket.samples += 1;
    if (isTwo) bucket.twoCount += 1;
    else bucket.oneCount += 1;
    if (analysis.observedGapMin != null) {
      bucket.gapSum += analysis.observedGapMin;
      bucket.gapCount += 1;
    }

    state.gmb80mPattern[dayKey][hourKey] = bucket;
    state.gmb80mPattern.lastLogAt = Date.now();
    state.gmb80mPattern.totalSamples += 1;
    save80mPattern();
  }

  function t() {
    return DATA.I18N[state.lang] || DATA.I18N.zh;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNowTime() {
    return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function walkMinutes(meters) {
    if (meters == null) return null;
    return Math.max(1, Math.round(meters / 75));
  }

  function formatDist(meters) {
    if (meters == null) return '';
    if (meters >= 1000) return `${(meters / 1000).toFixed(1)}km`;
    return `${meters}m`;
  }

  function getDistanceTo(lat, lng) {
    if (!state.userCoords || lat == null || lng == null) return null;
    return API.distanceMeters(state.userCoords.lat, state.userCoords.lng, lat, lng);
  }

  function showToast(message) {
    const el = document.getElementById('toastEl');
    el.textContent = message;
    el.classList.remove('hidden');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  // ---- Theme & Language ----
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? '#0a1019' : '#059669');
    }
    const sun = document.getElementById('themeIconSun');
    const moon = document.getElementById('themeIconMoon');
    if (state.theme === 'dark') {
      sun.classList.remove('hidden');
      moon.classList.add('hidden');
    } else {
      sun.classList.add('hidden');
      moon.classList.remove('hidden');
    }
  }

  // ---- GPS Geolocation ----
  function requestDeviceGps(showFeedback = true) {
    if (!('geolocation' in navigator)) {
      if (showFeedback) showToast(t().toastGpsFail);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.gpsMode = 'gps';
        state.userCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        };
        if (state.activeTab === 'nearby') {
          focusNearest80mStop();
        }
        if (showFeedback) showToast(t().toastGpsOk);
        renderAll();
      },
      () => {
        state.gpsMode = 'anchor';
        state.userCoords = { ...(DATA.ANCHORS[state.anchorId] || DATA.ANCHORS.parc) };
        if (showFeedback) showToast(t().toastGpsFail);
        renderAll();
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 45000 }
    );
  }

  function selectAnchor(anchorId) {
    const anchor = DATA.ANCHORS[anchorId] || DATA.ANCHORS.parc;
    state.gpsMode = 'anchor';
    state.anchorId = anchor.id;
    state.userCoords = { lat: anchor.lat, lng: anchor.lng };
    saveStorage(STORAGE_KEYS.anchor, anchor.id);
    if (state.activeTab === 'nearby') {
      focusNearest80mStop();
    } else if (state.activeTab === 'go_to') {
      runGoToDestination(state.goToHub || state.goToSelectedHubId, true);
    }
    renderAll();
  }

  function focusNearest80mStop() {
    let bestSeq = 1;
    let bestDist = Infinity;
    DATA.GMB_80M.stops.slice(0, 6).forEach((s) => {
      const d = getDistanceTo(s.lat, s.lng);
      if (d != null && d < bestDist) {
        bestDist = d;
        bestSeq = s.stopSeq;
      }
    });
    state.gmb80mFocusSeq = bestSeq;
  }

  // ---- Live Data Fetching ----
  async function refreshAllLiveData(manual = false) {
    if (state.isRefreshing) return;
    state.isRefreshing = true;
    const spinner = document.getElementById('refreshSpinner');
    spinner.classList.add('is-spinning');
    updateHeaderMeta();

    try {
      const [gmbResult, pinResults] = await Promise.all([
        API.fetchGmb80mAllStopsEta().catch(() => ({ etasBySeq: {}, generatedAt: null })),
        Promise.all(
          state.pins.map(async (pin) => {
            const [etas, posRes] = await Promise.all([
              API.fetchPinEta(pin),
              (pin.operator === 'KMB' || pin.operator === 'JOINT')
                ? API.locateNearestUpstreamBus(pin).catch(() => null)
                : Promise.resolve(null)
            ]);
            return {
              id: pin.id,
              etas,
              upstreamBus: posRes ? posRes.upstreamBus : null
            };
          })
        )
      ]);

      const gmbMap = gmbResult && gmbResult.etasBySeq ? gmbResult.etasBySeq : {};
      if (Object.keys(gmbMap).length > 0) {
        state.gmb80mEtas = gmbMap;
        state.gmb80mGeneratedAt = gmbResult.generatedAt || null;
        updateGmb80mLastSeen(gmbMap);
        state.gmb80mAnalysis = analyzeGmb80mLoop(gmbMap);
        record80mPatternObservation(state.gmb80mAnalysis);
      }
      state.gmb80mLoading = false;

      pinResults.forEach((r) => {
        state.pinEtas[r.id] = r.etas;
        state.pinBusPos[r.id] = r.upstreamBus;
      });
      state.pinLoading = false;

      state.lastUpdatedTime = formatNowTime();
      state.countdown = REFRESH_INTERVAL_SEC;

      if (state.activeTab === 'go_to' && (state.goToHub || state.goToSelectedHubId)) {
        runGoToDestination(state.goToHub || state.goToSelectedHubId, true);
      }

      if (manual) {
        showToast(t().toastRefreshed);
      }
    } finally {
      state.isRefreshing = false;
      spinner.classList.remove('is-spinning');
      renderAll();
    }
  }

  async function refreshWeather() {
    try {
      state.weather = await API.fetchHkoWeather(state.lang);
      renderWeather();
    } catch {
      // Keep previous or placeholder gracefully
    }
  }

  // ---- Rendering Helpers ----
  function updateHeaderMeta() {
    const strings = t();
    const metaEl = document.getElementById('lastUpdatedText');
    if (state.isRefreshing && !state.lastUpdatedTime) {
      metaEl.textContent = strings.loadingLive;
    } else if (state.isRefreshing) {
      metaEl.textContent = strings.refreshing;
    } else if (state.lastUpdatedTime) {
      metaEl.textContent = strings.updatedAt(state.lastUpdatedTime, state.countdown);
    } else {
      metaEl.textContent = strings.loadingLive;
    }

    // Update SVG circular countdown ring
    const ring = document.getElementById('refreshRingProgress');
    if (ring) {
      const progress = (REFRESH_INTERVAL_SEC - state.countdown) / REFRESH_INTERVAL_SEC;
      ring.style.strokeDasharray = String(RING_CIRCUMFERENCE);
      ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * progress);
    }
  }

  function renderWeather() {
    const strings = t();
    const tempEl = document.getElementById('weatherTemp');
    const iconEl = document.getElementById('weatherIcon');
    const stationEl = document.getElementById('weatherStationName');
    const warnEl = document.getElementById('weatherWarningPill');
    const detailsEl = document.getElementById('weatherDetailsRow');

    if (!state.weather) {
      tempEl.textContent = '--°';
      return;
    }

    const w = state.weather;
    iconEl.textContent = w.emoji || '⛅';
    tempEl.textContent = `${w.temp}°C`;
    stationEl.textContent = strings.weatherTitle(w.station);

    if (w.warnings && w.warnings.length > 0) {
      warnEl.textContent = w.warnings[0].slice(0, 22);
      warnEl.classList.add('has-warning');
    } else {
      warnEl.textContent = strings.weatherNoWarn;
      warnEl.classList.remove('has-warning');
    }

    const metrics = [];
    if (w.humidity != null) metrics.push(strings.weatherHumidity(w.humidity));
    if (w.uv) metrics.push(strings.weatherUv(w.uv.value, w.uv.desc));
    detailsEl.innerHTML = metrics.map((m) => `<span>${escapeHtml(m)}</span>`).join('');
  }

  function getOperatorLabel(op) {
    if (op === 'JOINT') return t().opJoint || '聯營';
    return op;
  }

  function renderPrimaryEtaBlock(etas, loading) {
    const strings = t();
    if (loading) {
      return `
        <div class="eta-primary">
          <div class="skeleton" style="width:74px;height:28px;"></div>
          <div class="skeleton" style="width:58px;height:14px;margin-top:6px;"></div>
        </div>
      `;
    }

    if (!etas || etas.length === 0) {
      return `
        <div class="eta-primary">
          <span class="eta-no-gps">${escapeHtml(strings.noLiveBusYet)}</span>
        </div>
      `;
    }

    const first = etas[0];
    const isArriving = first.min === 0 || first.min === 1;
    const primaryHtml = isArriving
      ? `<span class="eta-big-arriving">${escapeHtml(first.min === 0 ? strings.departing : strings.arriving)}</span>`
      : `<div class="eta-big-row"><span class="eta-big-num tabular-nums">${first.min}</span><span class="eta-big-unit">${escapeHtml(strings.minUnit)}</span></div>`;

    const badgeClass = first.isGps ? 'is-gps' : 'is-sched';
    const badgeLabel = first.isGpsEst ? strings.gpsEstTag : first.isGps ? strings.gpsTag : strings.schedTag;
    const badgeInner = first.isGps
      ? `<span class="dot-gps pulsing" style="width:6px;height:6px;"></span>${escapeHtml(badgeLabel)}`
      : `<span aria-hidden="true">◷</span>${escapeHtml(badgeLabel)}`;

    return `
      <div class="eta-primary">
        ${primaryHtml}
        <div class="eta-source-row tabular-nums">
          ${first.co ? `<span class="co-mini co-${escapeHtml(first.co)}">${escapeHtml(first.co)}</span>` : ''}
          ${first.clock ? `<span>${escapeHtml(first.clock)}</span>` : ''}
          <span class="source-badge ${badgeClass}">${badgeInner}</span>
        </div>
      </div>
    `;
  }

  function renderSecondaryEtaChips(etas, loading) {
    const strings = t();
    if (loading) {
      return `
        <div class="next-etas-row">
          <div class="skeleton" style="width:78px;height:26px;"></div>
          <div class="skeleton" style="width:78px;height:26px;"></div>
        </div>
      `;
    }

    const rest = (etas || []).slice(1, 3);
    if (!rest.length) {
      const first = (etas || [])[0];
      if (first && (first.remarkTc || first.remarkEn)) {
        const rmk = state.lang === 'zh' ? first.remarkTc : first.remarkEn;
        if (rmk) return `<span class="stop-meta-line">${escapeHtml(rmk)}</span>`;
      }
      return `<span class="stop-meta-line"></span>`;
    }

    return `
      <div class="next-etas-row tabular-nums">
        ${rest
          .map((e) => {
            const label = e.min <= 1 ? strings.arriving : `${e.min}${strings.minUnit}`;
            const indicator = e.isGps
              ? `<span class="dot-gps" style="width:6px;height:6px;box-shadow:none;"></span>`
              : `<span class="icon-sched" aria-hidden="true">◷</span>`;
            return `
              <span class="eta-chip ${e.isGps ? 'is-gps' : ''}">
                ${indicator}
                <strong>${escapeHtml(label)}</strong>
                ${e.clock ? `<span class="eta-chip-clock">${escapeHtml(e.clock)}</span>` : ''}
                ${e.co ? `<span class="co-mini co-${escapeHtml(e.co)}">${escapeHtml(e.co)}</span>` : ''}
              </span>
            `;
          })
          .join('')}
      </div>
    `;
  }

  // ---- Core GMB 80M Hero Renderer ----
  function render80mRadarStrip(analysis, focusedStop) {
    if (!analysis || state.gmb80mLoading) return '';
    const strings = t();
    const gmb = DATA.GMB_80M;

    // 1) Fleet status badge (2-bus vs 1-bus)
    let fleetClass = 'fleet-sched';
    let fleetText = strings.fleetSchedOnly;
    if (analysis.fleetMode === 'two_live') {
      fleetClass = 'fleet-two';
      fleetText = strings.fleetTwoLive(analysis.detectedCount);
    } else if (analysis.fleetMode === 'one_live') {
      fleetClass = 'fleet-one';
      fleetText = strings.fleetOneLive;
    } else if (analysis.fleetMode === 'two_gap') {
      fleetClass = 'fleet-two';
      fleetText = `${strings.fleetTwoEst} ${analysis.observedGapMin}${strings.minUnit}`;
    } else if (analysis.fleetMode === 'one_gap') {
      fleetClass = 'fleet-one';
      fleetText = `${strings.fleetOneEst} ${analysis.observedGapMin}${strings.minUnit}`;
    }

    // 2) Live bus LAST PASSED STOP summary (shows where the van physically just passed!)
    const busLabels = analysis.liveBuses.map((b) => {
      const fromSt = gmb.stops.find((s) => s.stopSeq === b.fromSeq);
      const fName = fromSt ? (state.lang === 'zh' ? fromSt.shortTc : fromSt.shortEn) : `#${b.fromSeq}`;
      return strings.busLastPassed(b.fromSeq, fName);
    });

    // 3) Smart turnaround estimation when viewing Parc Palais (#1) or Jordan (#4)
    let estimateNote = '';
    if (focusedStop.stopSeq === 1 && analysis.etaReturnParc != null) {
      estimateNote = strings.busReturningParc(analysis.etaReturnParc, analysis.estNextDepFromParc);
    } else if (focusedStop.stopSeq === 4 && analysis.etaToJordan != null && busLabels.length > 0) {
      estimateNote = strings.busHeadingJordan(analysis.etaToJordan);
    }

    // 4) Anti-disappear GPS signal dropout cushion for focused stop
    const cushion = getCushionedGpsForStop(focusedStop.stopSeq);

    return `
      <div class="radar-strip">
        <div class="radar-top-row">
          <span class="fleet-pill ${fleetClass}">
            <span class="fleet-dot"></span>
            ${escapeHtml(fleetText)}
          </span>
          ${analysis.observedGapMin != null
            ? `<span class="radar-gap tabular-nums">${state.lang === 'zh' ? '班距' : 'Gap'} ~${analysis.observedGapMin}${strings.minUnit}</span>`
            : ''}
        </div>

        ${busLabels.length > 0
          ? `<div class="radar-line">${escapeHtml(strings.busLocPrefix)}<strong>${escapeHtml(busLabels.join(' · '))}</strong></div>`
          : ''}

        ${estimateNote
          ? `<div class="radar-line radar-est">✦ ${escapeHtml(estimateNote)}</div>`
          : ''}

        ${cushion
          ? `<div class="radar-cushion tabular-nums">⚠ ${escapeHtml(strings.cushionDropped(cushion.clock, cushion.estMin))}</div>`
          : ''}

        ${analysis.staleMinutes >= 2
          ? `<div class="radar-cushion tabular-nums">⚠ ${escapeHtml(strings.feedStale(analysis.staleMinutes))}</div>`
          : ''}
      </div>
    `;
  }

  function render80mPatternDrawer() {
    const strings = t();
    const dayType = state.gmb80mPatternDayType;
    const { buckets, totalSamples } = getMerged80mPattern(dayType);
    const currentHour = new Date().getHours();
    const isCurrentDayType = (isWeekendNow() ? 'weekend' : 'weekday') === dayType;

    // Official prior: Mon-Fri 10m (~2 buses), Sat-Sun 15m (~1 bus)
    const priorIsTwo = dayType === 'weekday';
    const hours = [];
    for (let h = 7; h <= 21; h++) hours.push(h);

    const barsHtml = hours
      .map((h) => {
        const b = buckets[String(h)];
        const hasReal = b && b.samples > 0;
        let barClass = priorIsTwo ? 'bar-prior-two' : 'bar-prior-one';
        let label = priorIsTwo ? '2' : '1';
        let title = `${String(h).padStart(2, '0')}:00 · ${priorIsTwo ? strings.patternLegendTwo : strings.patternLegendOne} (${strings.patternLegendPrior})`;

        if (hasReal) {
          const twoRatio = b.twoCount / b.samples;
          const avgGap = b.gapCount ? Math.round(b.gapSum / b.gapCount) : null;
          if (twoRatio >= 0.5) {
            barClass = 'bar-real-two';
            label = '2';
          } else {
            barClass = 'bar-real-one';
            label = '1';
          }
          title = `${String(h).padStart(2, '0')}:00 · ${b.samples} samples${avgGap ? ` (~${avgGap}m)` : ''}`;
        }

        const isNow = isCurrentDayType && h === currentHour;
        return `
          <div class="pattern-col ${isNow ? 'is-now' : ''}" title="${escapeHtml(title)}">
            <div class="pattern-bar-track">
              <div class="pattern-bar ${barClass}">${label}</div>
            </div>
            <span class="pattern-hr tabular-nums">${h}</span>
          </div>
        `;
      })
      .join('');

    return `
      <div class="pattern-drawer">
        <div class="pattern-head">
          <div class="pattern-day-switch">
            <button type="button" class="mini-pill-btn ${dayType === 'weekday' ? 'active' : ''}" data-pattern-day="weekday">${escapeHtml(strings.patternWeekday)}</button>
            <button type="button" class="mini-pill-btn ${dayType === 'weekend' ? 'active' : ''}" data-pattern-day="weekend">${escapeHtml(strings.patternWeekend)}</button>
          </div>
          <div class="pattern-legend">
            <span class="pl-item"><i class="pl-swatch sw-two"></i>${escapeHtml(strings.patternLegendTwo)}</span>
            <span class="pl-item"><i class="pl-swatch sw-one"></i>${escapeHtml(strings.patternLegendOne)}</span>
          </div>
        </div>

        <div class="pattern-chart">${barsHtml}</div>

        <div class="pattern-note">
          ${escapeHtml(strings.patternSamplesNote(totalSamples))}
        </div>
      </div>
    `;
  }

  function formatClockPlusMinutes(addMin) {
    const d = new Date(Date.now() + addMin * 60000);
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function is80mOutsideOperatingHours() {
    const h = new Date().getHours();
    return h < 7 || h >= 22;
  }

  // Return ONLY real live GPS arrivals for GMB 80M (never fake scheduled timetable entries!)
  // For Stop #1 (Parc Palais) when TD hides Stop 1 GPS until departure, synthesize a GPS-derived turnaround estimate!
  function get80mLiveOnlyEtas(stopSeq, analysis) {
    const raw = state.gmb80mEtas[stopSeq] || [];
    const gpsOnly = raw.filter((e) => e.isGps);
    if (gpsOnly.length > 0) return gpsOnly;

    // If viewing Stop 1 (Parc Palais) and a real GPS van is tracked returning on the loop, estimate next departure from it
    if (stopSeq === 1 && analysis && analysis.estNextDepFromParc != null) {
      return [
        {
          min: analysis.estNextDepFromParc,
          clock: formatClockPlusMinutes(analysis.estNextDepFromParc),
          isGps: true,
          isGpsEst: true,
          remarkTc: t().gpsEstSubnote(analysis.etaReturnParc, analysis.estNextDepFromParc),
          remarkEn: t().gpsEstSubnote(analysis.etaReturnParc, analysis.estNextDepFromParc)
        }
      ];
    }

    // Check anti-disappear GPS signal cushion if a live van briefly lost signal (<3 min ago)
    const cushion = getCushionedGpsForStop(stopSeq);
    if (cushion) {
      return [
        {
          min: cushion.estMin,
          clock: cushion.clock,
          isGps: true,
          isGpsEst: true,
          remarkTc: t().cushionDropped(cushion.clock, cushion.estMin),
          remarkEn: t().cushionDropped(cushion.clock, cushion.estMin)
        }
      ];
    }

    return [];
  }

  function renderGmb80mHero() {
    const mount = document.getElementById('gmb80mHeroMount');
    const strings = t();
    const gmb = DATA.GMB_80M;
    const focusedStop = gmb.stops.find((s) => s.stopSeq === state.gmb80mFocusSeq) || gmb.stops[0];
    const analysis = state.gmb80mAnalysis;
    const focusedEtas = get80mLiveOnlyEtas(focusedStop.stopSeq, analysis);
    const distM = getDistanceTo(focusedStop.lat, focusedStop.lng);
    const walkM = walkMinutes(distM);
    const activeBusPassedSeqs = new Set((analysis && analysis.liveBuses ? analysis.liveBuses : []).map((b) => b.fromSeq));
    const outsideHours = is80mOutsideOperatingHours();

    // Find physically nearest stop among stops 1..6
    let nearestSeq = 1;
    let minD = Infinity;
    gmb.stops.slice(0, 6).forEach((s) => {
      const d = getDistanceTo(s.lat, s.lng);
      if (d != null && d < minD) {
        minD = d;
        nearestSeq = s.stopSeq;
      }
    });

    const stopName = state.lang === 'zh' ? focusedStop.nameTc : focusedStop.nameEn;
    const destName = state.lang === 'zh' ? focusedStop.destTc : focusedStop.destEn;

    const timelineHtml = state.gmb80mLoopExpanded
      ? `
        <div class="loop-timeline">
          ${gmb.stops
            .map((st) => {
              // Real GPS only on the 7-stop loop (never show unfollowed scheduled times!)
              const stEtas = get80mLiveOnlyEtas(st.stopSeq, analysis);
              const first = stEtas[0];
              const hasLiveGps = Boolean(first && first.isGps && !first.isGpsEst);
              const isBusJustPassed = activeBusPassedSeqs.has(st.stopSeq);
              const isFocused = st.stopSeq === focusedStop.stopSeq;
              const isNearest = st.stopSeq === nearestSeq;
              const stDist = getDistanceTo(st.lat, st.lng);
              const stTitle = state.lang === 'zh' ? st.nameTc : st.nameEn;

              let etaSummaryHtml = '';
              if (state.gmb80mLoading) {
                etaSummaryHtml = `<div class="skeleton" style="width:62px;height:20px;"></div>`;
              } else if (!stEtas.length) {
                etaSummaryHtml = `<span class="stop-meta-line">—</span>`;
              } else {
                etaSummaryHtml = stEtas
                  .slice(0, 2)
                  .map((e, i) => {
                    const txt = e.min <= 1 ? (state.lang === 'zh' ? '將到' : 'Due') : `${e.isGpsEst ? '~' : ''}${e.min}${strings.minUnit}`;
                    if (i === 0) {
                      return `
                        <span class="source-badge is-gps tabular-nums">
                          <span class="dot-gps" style="width:6px;height:6px;box-shadow:none;"></span>
                          ${escapeHtml(txt)}
                        </span>
                      `;
                    }
                    return `<span class="eta-chip-clock tabular-nums" style="font-size:12px;">${escapeHtml(txt)}</span>`;
                  })
                  .join('');
              }

              return `
                <div class="loop-stop-row ${hasLiveGps ? 'has-live-gps' : ''} ${isFocused ? 'is-focused' : ''}" data-80m-seq="${st.stopSeq}">
                  <span class="loop-seq-node tabular-nums">${isBusJustPassed ? '🚐' : st.stopSeq}</span>
                  <div class="loop-stop-main">
                    <div class="loop-stop-title">${escapeHtml(stTitle)}</div>
                    <div class="loop-stop-sub tabular-nums">
                      ${stDist != null ? `<span>${formatDist(stDist)}</span>` : ''}
                      ${isNearest ? `<span class="nearest-tag">${escapeHtml(strings.nearestBadge)}</span>` : ''}
                      ${isBusJustPassed ? `<span class="bus-here-tag">${escapeHtml(strings.busJustPassedTag)}</span>` : ''}
                    </div>
                  </div>
                  <div class="loop-stop-etas">${etaSummaryHtml}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    mount.innerHTML = `
      <section class="hero-80m" aria-label="GMB 80M Core Tracker">
        <div class="hero-80m-banner">
          <div class="hero-top-row">
            <div class="hero-route-identity">
              <span class="hero-badge">80M</span>
              <div class="hero-title-wrap">
                <h2>${escapeHtml(state.lang === 'zh' ? gmb.titleZh : gmb.titleEn)}</h2>
                <p>${escapeHtml(strings.heroCoreTag)} · ${escapeHtml(state.lang === 'zh' ? gmb.serviceHoursZh : gmb.serviceHoursEn)}</p>
              </div>
            </div>
            <span class="hero-fare-pill tabular-nums">${escapeHtml(gmb.fare)}</span>
          </div>

          <div class="hero-focus-bar">
            <button type="button" class="hero-focus-btn ${focusedStop.stopSeq === 1 ? 'active' : ''}" data-80m-seq="1">
              ${escapeHtml(strings.heroFocusOut)}
            </button>
            <button type="button" class="hero-focus-btn ${focusedStop.stopSeq === 4 ? 'active' : ''}" data-80m-seq="4">
              ${escapeHtml(strings.heroFocusIn)}
            </button>
          </div>
        </div>

        <div class="hero-featured">
          <div class="hero-stop-info">
            <div class="hero-stop-kicker">
              <span>#${focusedStop.stopSeq} · ${escapeHtml(destName)}</span>
              ${focusedStop.stopSeq === nearestSeq ? `<span>· ${escapeHtml(strings.nearestBadge)}</span>` : ''}
            </div>
            <div class="hero-stop-name">${escapeHtml(stopName)}</div>
            <div class="hero-stop-meta tabular-nums">
              ${distM != null ? `📍 ${formatDist(distM)} · ${escapeHtml(strings.walkApprox(walkM))}` : ''}
            </div>
          </div>
          ${!state.gmb80mLoading && focusedEtas.length === 0
            ? `<div class="eta-primary"><span class="eta-big-unit" style="text-align:right;">${escapeHtml(outsideHours ? strings.outsideHours80m : strings.noLiveGps80m)}</span></div>`
            : renderPrimaryEtaBlock(focusedEtas, state.gmb80mLoading)}
        </div>

        <div class="hero-next-chips">
          ${renderSecondaryEtaChips(focusedEtas, state.gmb80mLoading)}
        </div>

        ${render80mRadarStrip(analysis, focusedStop)}

        <div class="loop-toggle-row" id="toggle80mPatternBtn" role="button" tabindex="0" aria-expanded="${state.gmb80mPatternOpen}">
          <span>📊 ${escapeHtml(strings.patternToggleTitle)}</span>
          <span class="loop-toggle-chevron ${state.gmb80mPatternOpen ? 'open' : ''}">▾</span>
        </div>

        ${state.gmb80mPatternOpen ? render80mPatternDrawer() : ''}

        <div class="loop-toggle-row" id="toggle80mLoopBtn" role="button" tabindex="0" aria-expanded="${state.gmb80mLoopExpanded}">
          <span>${escapeHtml(strings.heroAllStopsTitle(gmb.stops.length))}</span>
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <span style="font-size:11.5px;font-weight:500;color:var(--text-tertiary);">${escapeHtml(strings.heroTapStopHint)}</span>
            <span class="loop-toggle-chevron ${state.gmb80mLoopExpanded ? 'open' : ''}">▾</span>
          </span>
        </div>

        ${timelineHtml}
      </section>
    `;
  }

  // ---- Smart "Best Catch Now" Banner (Walking Time + Live ETA, Zero Google Maps API) ----
  function renderSmartCatch(visiblePins) {
    const mount = document.getElementById('smartCatchMount');
    const strings = t();

    // Combine currently focused 80M stop + visible pinned stops
    const gmbStop = DATA.GMB_80M.stops.find((s) => s.stopSeq === state.gmb80mFocusSeq) || DATA.GMB_80M.stops[0];
    const candidates = [
      {
        operator: 'GMB',
        route: '80M',
        badgeStyle: '',
        stopName: state.lang === 'zh' ? gmbStop.shortTc : gmbStop.shortEn,
        dest: state.lang === 'zh' ? gmbStop.destTc : gmbStop.destEn,
        dist: getDistanceTo(gmbStop.lat, gmbStop.lng),
        etas: get80mLiveOnlyEtas(gmbStop.stopSeq, state.gmb80mAnalysis)
      },
      ...visiblePins.map((p) => {
        const lineObj = p.operator === 'MTR' ? DATA.MTR_LINES[p.line] : null;
        return {
          operator: p.operator,
          route: p.route,
          badgeStyle: lineObj ? `background:${lineObj.color};color:#fff;` : '',
          stopName: state.lang === 'zh' ? p.stopNameTc : p.stopNameEn,
          dest: state.lang === 'zh' ? p.destTc : p.destEn,
          dist: getDistanceTo(p.lat, p.lng),
          etas: state.pinEtas[p.id] || []
        };
      })
    ]
      .filter((c) => c.etas && c.etas.length > 0 && c.dist != null)
      .map((c) => {
        const walkM = walkMinutes(c.dist);
        const catchable = c.etas.find((e) => e.min >= walkM) || c.etas[0];
        const margin = catchable.min - walkM;
        return { ...c, walkM, catchable, margin };
      })
      .sort((a, b) => {
        const scoreA = a.catchable.min + (a.margin < 0 ? 15 : 0) + (a.catchable.isGps ? 0 : 2);
        const scoreB = b.catchable.min + (b.margin < 0 ? 15 : 0) + (b.catchable.isGps ? 0 : 2);
        return scoreA - scoreB;
      });

    if (candidates.length === 0) {
      mount.innerHTML = '';
      return;
    }

    const best = candidates[0];
    const headline =
      state.lang === 'zh'
        ? `建議搭 ${best.operator} ${best.route}（${best.dest}）· ${best.catchable.min <= 1 ? strings.arriving : `${best.catchable.min} 分鐘後到站`}`
        : `Best catch: ${best.operator} ${best.route} (${best.dest}) · ${best.catchable.min <= 1 ? strings.arriving : `in ${best.catchable.min} min`}`;

    const subtext =
      state.lang === 'zh'
        ? `步行約 ${best.walkM} 分鐘到「${best.stopName}」（${formatDist(best.dist)}），到達後候車約 ${Math.max(0, best.margin)} 分鐘。`
        : `~${best.walkM} min walk to ${best.stopName} (${formatDist(best.dist)}), ~${Math.max(0, best.margin)} min wait at stop.`;

    const compareHtml = state.compareOpen
      ? `
        <div class="smart-compare-list">
          ${candidates
            .slice(0, 4)
            .map((item) => {
              const statusTxt = item.margin >= 1 ? strings.smartOk : item.margin === 0 ? strings.smartTight : strings.smartMiss;
              return `
                <div class="smart-compare-row tabular-nums">
                  <div style="display:flex;align-items:center;gap:7px;min-width:0;">
                    <span class="op-badge op-badge-sm op-${item.operator}" style="${item.badgeStyle}">${escapeHtml(item.route)}</span>
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;">${escapeHtml(item.stopName)}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;color:var(--text-secondary);">
                    <span>🚶${item.walkM}m → ${item.catchable.min}m</span>
                    <span class="source-badge ${item.margin >= 0 ? 'is-gps' : 'is-sched'}">${escapeHtml(statusTxt)}</span>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    mount.innerHTML = `
      <div class="smart-card">
        <div class="smart-top">
          <div style="min-width:0;">
            <span class="smart-kicker">${escapeHtml(strings.smartBadge)}</span>
            <p class="smart-headline">${escapeHtml(headline)}</p>
            <p class="smart-sub">${escapeHtml(subtext)}</p>
          </div>
          ${candidates.length > 1
            ? `<button type="button" id="toggleSmartCompareBtn" class="action-btn">${escapeHtml(state.compareOpen ? strings.smartHide : strings.smartCompare)}</button>`
            : ''}
        </div>
        ${compareHtml}
      </div>
    `;
  }

  function formatBusLocationBanner(busPos) {
    if (!busPos) return '';
    const strings = t();
    const stopName = state.lang === 'zh' ? busPos.lastStopTc : busPos.lastStopEn;
    const locTxt = busPos.atTerminus
      ? strings.busAtTerminus(busPos.lastPassedSeq, stopName)
      : strings.busLastPassed(busPos.lastPassedSeq, stopName);
    const awayTxt =
      busPos.stopsAway === 0
        ? strings.busApproachingYou
        : strings.busStopsAway(busPos.stopsAway);
    return `
      <div class="bus-gps-loc-strip">
        <span class="bus-gps-loc-icon" aria-hidden="true">🚌</span>
        <span class="bus-gps-loc-text"><strong>${escapeHtml(locTxt)}</strong> · ${escapeHtml(awayTxt)}</span>
      </div>
    `;
  }

  // ---- Pinned Stop Card Renderer ----
  function renderPinCard(pin) {
    const strings = t();
    const etas = state.pinEtas[pin.id] || [];
    const busPos = state.pinBusPos[pin.id] || null;
    const distM = getDistanceTo(pin.lat, pin.lng);
    const walkM = walkMinutes(distM);
    const stopName = state.lang === 'zh' ? pin.stopNameTc : pin.stopNameEn;
    const destName = state.lang === 'zh' ? pin.destTc : pin.destEn;

    const lineObj = pin.operator === 'MTR' ? DATA.MTR_LINES[pin.line] : null;
    const badgeStyle = lineObj ? `background:${lineObj.color};color:#fff;` : '';

    return `
      <article class="eta-card" data-pin-id="${escapeHtml(pin.id)}">
        <div class="eta-card-top">
          <div class="eta-card-left">
            <div class="op-badge-col">
              <span class="op-badge op-${escapeHtml(pin.operator)}" style="${badgeStyle}">${escapeHtml(pin.route)}</span>
              <span class="op-tag-text">${escapeHtml(getOperatorLabel(pin.operator))}</span>
            </div>
            <div class="stop-copy">
              <div class="stop-name">${escapeHtml(stopName)}</div>
              <div class="stop-dest">${escapeHtml(destName)}</div>
              <div class="stop-meta-line tabular-nums">
                ${distM != null ? `<span>📍 ${formatDist(distM)} (${walkM}${strings.minUnit})</span>` : ''}
                ${pin.operator === 'MTR' && etas[0] && etas[0].plat ? `<span>· ${escapeHtml(strings.platLabel(etas[0].plat))}</span>` : ''}
              </div>
            </div>
          </div>
          ${renderPrimaryEtaBlock(etas, state.pinLoading)}
        </div>
        ${busPos ? formatBusLocationBanner(busPos) : ''}
        <div class="eta-card-footer">
          ${renderSecondaryEtaChips(etas, state.pinLoading)}
          <div class="card-actions">
            <button type="button" class="action-btn danger" data-remove-pin="${escapeHtml(pin.id)}">${escapeHtml(strings.unpin)}</button>
          </div>
        </div>
      </article>
    `;
  }

  function getVisiblePinsForTab() {
    if (state.activeTab === 'from_home') {
      return state.pins.filter((p) => (p.presets || []).includes('from_home'));
    }
    if (state.activeTab === 'going_home') {
      return state.pins.filter((p) => (p.presets || []).includes('going_home'));
    }
    if (state.activeTab === 'nearby') {
      return [...state.pins].sort((a, b) => {
        const da = getDistanceTo(a.lat, a.lng) ?? 999999;
        const db = getDistanceTo(b.lat, b.lng) ?? 999999;
        return da - db;
      });
    }
    return state.pins;
  }

  // ---- Zero-API "Go To / 去邊度" Destination Finder ----
  async function runGoToDestination(hubOrQuery, silent = false) {
    const token = ++state.goToToken;
    if (typeof hubOrQuery === 'string') {
      const matched = DATA.DESTINATION_HUBS.find((h) => h.id === hubOrQuery);
      if (matched) {
        state.goToSelectedHubId = matched.id;
        state.goToCustomQuery = '';
      } else {
        state.goToSelectedHubId = '';
        state.goToCustomQuery = hubOrQuery;
      }
    } else if (hubOrQuery && hubOrQuery.id) {
      state.goToSelectedHubId = hubOrQuery.id;
    }

    if (!silent) {
      state.goToLoading = true;
      renderAll();
    }

    try {
      const result = await API.findDirectRoutesToDestination(hubOrQuery, state.userCoords);
      if (token !== state.goToToken) return;
      state.goToHub = result.hub;
      state.goToOptions = result.options || [];
      if (!silent) {
        state.goToExpandedId = state.goToOptions.length > 0 ? state.goToOptions[0].id : null;
      }
    } catch {
      if (token !== state.goToToken) return;
      state.goToOptions = [];
    } finally {
      if (token === state.goToToken) {
        state.goToLoading = false;
        renderAll();
      }
    }
  }

  function pinGoToOption(optionId, presetId) {
    const opt = state.goToOptions.find((o) => o.id === optionId);
    if (!opt) return;
    const strings = t();
    const presetTab = strings.tabs.find((tb) => tb.id === presetId);
    const presetName = presetTab ? presetTab.label : presetId;

    const existing = state.pins.find((p) => p.id === opt.id);
    if (existing) {
      if (existing.presets.includes(presetId)) {
        existing.presets = existing.presets.filter((x) => x !== presetId);
        if (existing.presets.length === 0) {
          state.pins = state.pins.filter((p) => p.id !== existing.id);
        }
        showToast(strings.toastUnpinned(`${opt.operator} ${opt.route}`));
      } else {
        existing.presets.push(presetId);
        showToast(strings.toastPinned(`${opt.operator} ${opt.route}`, presetName));
      }
    } else {
      const pinObj = {
        id: opt.id,
        operator: opt.operator,
        route: opt.route,
        line: opt.line,
        sta: opt.sta,
        dir: opt.dir,
        serviceType: opt.serviceType,
        bound: opt.bound,
        stopId: opt.stopId,
        stopNameTc: opt.stopNameTc,
        stopNameEn: opt.stopNameEn,
        destTc: opt.destTc,
        destEn: opt.destEn,
        lat: opt.lat,
        lng: opt.lng,
        presets: [presetId]
      };
      state.pins.unshift(pinObj);
      state.pinEtas[pinObj.id] = opt.etas || [];
      showToast(strings.toastPinned(`${opt.operator} ${opt.route}`, presetName));
    }

    savePins();
    renderAll();
  }

  function renderGoToView() {
    const strings = t();
    const mount = document.getElementById('etaCardsMount');
    const featuredHubs = DATA.DESTINATION_HUBS.filter((h) => h.featured);
    const bonusHubs = DATA.DESTINATION_HUBS.filter((h) => !h.featured);
    const activeHub = state.goToHub || featuredHubs.find((h) => h.id === state.goToSelectedHubId) || featuredHubs[0];
    const destLabel = activeHub ? (state.lang === 'zh' ? activeHub.nameTc : activeHub.nameEn) : state.goToCustomQuery;

    const hubButtonsHtml = featuredHubs
      .map((h) => {
        const isActive = state.goToSelectedHubId === h.id;
        return `
          <button type="button" class="goto-hub-btn ${isActive ? 'active' : ''}" data-goto-hub="${h.id}">
            <span class="goto-hub-name">${escapeHtml(state.lang === 'zh' ? h.nameTc : h.nameEn)}</span>
            <span class="goto-hub-sub">${escapeHtml(state.lang === 'zh' ? h.nameEn : h.nameTc)}</span>
          </button>
        `;
      })
      .join('');

    const bonusChipsHtml = bonusHubs
      .map((h) => {
        const isActive = state.goToSelectedHubId === h.id;
        return `
          <button type="button" class="mini-pill-btn ${isActive ? 'active' : ''}" data-goto-hub="${h.id}">
            ${escapeHtml(state.lang === 'zh' ? h.nameTc : h.nameEn)}
          </button>
        `;
      })
      .join('');

    let resultsHtml = '';
    const originName =
      state.gpsMode === 'gps'
        ? state.lang === 'zh'
          ? '手機實時 GPS 位置'
          : 'Live Phone GPS'
        : state.lang === 'zh'
        ? (DATA.ANCHORS[state.anchorId] || DATA.ANCHORS.parc).zh
        : (DATA.ANCHORS[state.anchorId] || DATA.ANCHORS.parc).en;

    if (state.goToLoading) {
      resultsHtml = `
        <div class="empty-state">${escapeHtml(strings.goToLoading(destLabel))}</div>
        <div class="eta-card"><div class="skeleton" style="height:64px;"></div></div>
        <div class="eta-card"><div class="skeleton" style="height:64px;"></div></div>
      `;
    } else if (!state.goToOptions.length) {
      resultsHtml = `<div class="empty-state">${escapeHtml(strings.goToEmpty(destLabel))}</div>`;
    } else {
      const tipText = activeHub ? (state.lang === 'zh' ? activeHub.tipTc : activeHub.tipEn) : '';
      resultsHtml = `
        <div class="goto-context-strip">
          <div class="goto-route-bar">
            <span>📍 ${escapeHtml(strings.goToFromLabel)}<strong>${escapeHtml(originName)}</strong></span>
            <span>→</span>
            <span>🎯 ${escapeHtml(strings.goToToLabel)}<strong>${escapeHtml(destLabel)}</strong></span>
          </div>
          <div class="goto-logic-note">${escapeHtml(strings.goToLogicNote)}</div>
        </div>

        <div class="section-title-sm" style="padding:0 2px;">${escapeHtml(strings.goToFound(state.goToOptions.length, destLabel))}</div>
        ${tipText ? `<div class="goto-tip-box">💡 ${escapeHtml(tipText)}</div>` : ''}
        ${state.goToOptions
          .map((opt, idx) => {
            const walkM = walkMinutes(opt.walkDist);
            const stopName = state.lang === 'zh' ? opt.stopNameTc : opt.stopNameEn;
            const destName = state.lang === 'zh' ? opt.destTc : opt.destEn;
            const dropoffName = state.lang === 'zh' ? opt.dropoffTc : opt.dropoffEn;
            const badgeStyle = opt.color ? `background:${opt.color};color:#fff;` : '';
            const isExpanded = state.goToExpandedId === opt.id;

            const typeLabel =
              opt.kind === 'combo'
                ? strings.goToTypeCombo
                : opt.kind === 'mtr'
                ? strings.goToTypeMtr
                : strings.goToTypeBus;
            const typeClass =
              opt.kind === 'combo' ? 'type-combo' : opt.kind === 'mtr' ? 'type-mtr' : 'type-bus';

            const existing = state.pins.find((p) => p.id === opt.id);
            const inHome = Boolean(existing && existing.presets.includes('from_home'));
            const inReturn = Boolean(existing && existing.presets.includes('going_home'));

            const walkMapUrl =
              opt.lat != null && opt.lng != null
                ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${opt.lat},${opt.lng}`)}&travelmode=walking`
                : null;

            // Step-by-step itinerary details when expanded
            let stepsHtml = '';
            if (isExpanded) {
              const firstEtaMin = opt.etas && opt.etas[0] ? opt.etas[0].min : 5;
              const mtrLivePreview =
                opt.kind === 'combo' && opt.mtrNextEtas && opt.mtrNextEtas.length
                  ? ` · ${state.lang === 'zh' ? '佐敦站現時列車' : 'Jordan MTR now'}: ${opt.mtrNextEtas
                      .slice(0, 2)
                      .map((e) => (e.min <= 1 ? strings.arriving : `${e.min}${strings.minUnit}`))
                      .join(' / ')}`
                  : '';

              stepsHtml = `
                <div class="goto-steps-box">
                  <div class="goto-step-row">
                    <span class="goto-step-num">1</span>
                    <div class="goto-step-text">${escapeHtml(strings.goToStepWalk(walkM, formatDist(opt.walkDist), stopName))}</div>
                  </div>
                  ${opt.kind === 'combo'
                    ? `
                      <div class="goto-step-row">
                        <span class="goto-step-num">2</span>
                        <div class="goto-step-text">${escapeHtml(strings.goToStep80m(firstEtaMin, stopName))}</div>
                      </div>
                      <div class="goto-step-row">
                        <span class="goto-step-num">3</span>
                        <div class="goto-step-text">
                          ${escapeHtml(strings.goToStepTransferMtr(state.lang === 'zh' ? opt.mtrSummaryTc : opt.mtrSummaryEn))}
                          ${mtrLivePreview ? `<span class="goto-mtr-live">${escapeHtml(mtrLivePreview)}</span>` : ''}
                        </div>
                      </div>
                    `
                    : `
                      <div class="goto-step-row">
                        <span class="goto-step-num">2</span>
                        <div class="goto-step-text">${escapeHtml(strings.goToStepRide(opt.operator, opt.route, destName, opt.rideMin || 10, dropoffName))}</div>
                      </div>
                    `}
                  ${walkMapUrl
                    ? `
                      <div class="goto-step-actions">
                        <a href="${walkMapUrl}" target="_blank" rel="noopener noreferrer" class="action-btn primary goto-map-link">
                          ${escapeHtml(strings.goToOpenMap)} ↗
                        </a>
                      </div>
                    `
                    : ''}
                </div>
              `;
            }

            return `
              <article class="eta-card goto-card-clickable ${idx === 0 ? 'goto-card-best' : ''}" data-goto-toggle="${escapeHtml(opt.id)}">
                <div class="goto-card-badges">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    ${idx === 0 ? `<span class="goto-best-tag" style="margin-bottom:0;">${escapeHtml(strings.goToFastest)}</span>` : ''}
                    <span class="goto-type-pill ${typeClass}">${escapeHtml(typeLabel)}</span>
                  </div>
                  ${opt.totalEstMin ? `<span class="goto-total-pill tabular-nums">${escapeHtml(strings.goToTotalEst(opt.totalEstMin))}</span>` : ''}
                </div>

                <div class="eta-card-top">
                  <div class="eta-card-left">
                    <div class="op-badge-col">
                      <span class="op-badge op-${escapeHtml(opt.operator)}" style="${badgeStyle}${opt.kind === 'combo' ? 'font-size:11.5px;padding:6px 6px;' : ''}">${escapeHtml(opt.route)}</span>
                      <span class="op-tag-text">${opt.kind === 'combo' ? 'COMBO' : escapeHtml(opt.operator)}</span>
                    </div>
                    <div class="stop-copy">
                      <div class="stop-name">${escapeHtml(stopName)}</div>
                      <div class="stop-dest">${escapeHtml(destName)}</div>
                      <div class="stop-meta-line tabular-nums">
                        <span class="nearest-tag">🚶 ${escapeHtml(strings.goToWalkBoard(walkM, formatDist(opt.walkDist)))}</span>
                        <span>·</span>
                        <span>${escapeHtml(strings.goToDropoffHint(dropoffName))}</span>
                      </div>
                    </div>
                  </div>
                  ${renderPrimaryEtaBlock(opt.etas, false)}
                </div>

                ${stepsHtml}

                <div class="eta-card-footer">
                  <span class="goto-expand-hint">${escapeHtml(isExpanded ? strings.goToHideDetail : strings.goToTapDetail)}</span>
                  <div class="card-actions">
                    ${opt.canPin !== false
                      ? `
                        <button type="button" class="action-btn ${inHome ? 'primary' : ''}" data-goto-pin="${escapeHtml(opt.id)}" data-goto-preset="from_home">
                          ${escapeHtml(inHome ? strings.pinnedHome : strings.pinHome)}
                        </button>
                        <button type="button" class="action-btn ${inReturn ? 'primary' : ''}" data-goto-pin="${escapeHtml(opt.id)}" data-goto-preset="going_home">
                          ${escapeHtml(inReturn ? strings.pinnedReturn : strings.pinReturn)}
                        </button>
                      `
                      : ''}
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      `;
    }

    mount.innerHTML = `
      <section class="goto-panel">
        <div class="goto-head">
          <h2 class="goto-title">🧭 ${escapeHtml(strings.goToTitle)}</h2>
          <p class="goto-subtitle">${escapeHtml(strings.goToSubtitle)}</p>
        </div>

        <div class="goto-hub-grid">${hubButtonsHtml}</div>

        <form id="goToCustomForm" class="goto-custom-form">
          <input
            id="goToCustomInput"
            type="text"
            class="goto-custom-input"
            value="${escapeHtml(state.goToCustomQuery)}"
            placeholder="${escapeHtml(strings.goToSearchPlaceholder)}"
          />
          <button type="submit" class="action-btn primary" style="padding:7px 12px;">${state.lang === 'zh' ? '搵車' : 'Find'}</button>
        </form>

        <div class="goto-bonus-row">
          <span class="quick-chips-label">${state.lang === 'zh' ? '其他：' : 'More:'}</span>
          ${bonusChipsHtml}
        </div>
      </section>

      <div class="cards-stack">${resultsHtml}</div>
    `;
  }

  function renderGpsBar() {
    const bar = document.getElementById('gpsContextBar');
    const strings = t();
    const gpsBtn = document.getElementById('gpsLocateBtn');
    const gpsBtnLabel = document.getElementById('gpsBtnLabel');

    gpsBtn.classList.toggle('gps-active', state.gpsMode === 'gps');
    gpsBtnLabel.textContent = state.gpsMode === 'gps' ? strings.gpsActive : strings.gpsBtn;

    if (state.activeTab !== 'nearby' && state.activeTab !== 'go_to' && state.gpsMode !== 'gps') {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    if (state.gpsMode === 'gps') {
      bar.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:6px;font-weight:600;color:var(--accent-emerald-text);">
          <span class="dot-gps pulsing" style="width:7px;height:7px;"></span>
          ${escapeHtml(strings.gpsUsingPhone)}
        </span>
        <div class="gps-bar-pills">
          <button type="button" class="mini-pill-btn" data-anchor="parc">${escapeHtml(state.lang === 'zh' ? '君頤峰' : 'Parc Palais')}</button>
          <button type="button" class="mini-pill-btn" data-anchor="jordan">${escapeHtml(state.lang === 'zh' ? '佐敦站' : 'Jordan')}</button>
        </div>
      `;
    } else {
      bar.innerHTML = `
        <span>${escapeHtml(strings.gpsUsingAnchor)}</span>
        <div class="gps-bar-pills">
          <button type="button" class="mini-pill-btn ${state.anchorId === 'parc' ? 'active' : ''}" data-anchor="parc">${escapeHtml(state.lang === 'zh' ? '君頤峰' : 'Parc Palais')}</button>
          <button type="button" class="mini-pill-btn ${state.anchorId === 'jordan' ? 'active' : ''}" data-anchor="jordan">${escapeHtml(state.lang === 'zh' ? '佐敦站' : 'Jordan')}</button>
          <button type="button" class="mini-pill-btn" id="barRequestGpsBtn">📍 ${escapeHtml(strings.usePhoneGps)}</button>
        </div>
      `;
    }
  }

  // ---- Search Results View ----
  function renderSearchView() {
    const strings = t();
    const searchSection = document.getElementById('searchSection');
    const dashboardSection = document.getElementById('dashboardSection');
    const clearBtn = document.getElementById('clearSearchBtn');
    const statusText = document.getElementById('searchStatusText');
    const exitBtn = document.getElementById('exitSearchBtn');
    const container = document.getElementById('searchResultsContainer');

    const active = state.searchQuery.trim().length > 0;
    clearBtn.classList.toggle('hidden', !active);
    searchSection.classList.toggle('hidden', !active);
    dashboardSection.classList.toggle('hidden', active);

    if (!active) return;

    exitBtn.textContent = strings.exitSearch;

    if (state.searchLoading) {
      statusText.textContent = strings.searchingRoutes;
      container.innerHTML = `
        <div class="eta-card"><div class="skeleton" style="height:44px;"></div></div>
        <div class="eta-card"><div class="skeleton" style="height:44px;"></div></div>
      `;
      return;
    }

    statusText.textContent = strings.searchSummary(state.searchResults.length, state.searchQuery.trim());

    if (!state.searchResults.length) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(strings.noSearchResults)}</div>`;
      return;
    }

    container.innerHTML = state.searchResults
      .map((item, idx) => {
        const title = state.lang === 'zh' ? item.titleTc : item.titleEn;
        const sub = state.lang === 'zh' ? item.subtitleTc : item.subtitleEn;
        const badgeStyle = item.color ? `background:${item.color};color:#fff;` : '';
        const distM = item.lat != null ? getDistanceTo(item.lat, item.lng) : null;
        const hasDirButtons = Array.isArray(item.dirOptions) && item.dirOptions.length > 0;

        if (hasDirButtons) {
          return `
            <article class="eta-card search-route-card">
              <div class="eta-card-top" style="align-items:center;">
                <div class="eta-card-left" style="align-items:center;">
                  <div class="op-badge-col">
                    <span class="op-badge op-${escapeHtml(item.operator)}" style="${badgeStyle}">${escapeHtml(item.route)}</span>
                    <span class="op-tag-text">${escapeHtml(getOperatorLabel(item.operator))}</span>
                  </div>
                  <div class="stop-copy">
                    <div class="stop-name">${escapeHtml(title)}</div>
                    <div class="stop-dest">${escapeHtml(sub)}</div>
                  </div>
                </div>
              </div>
              <div class="search-dir-buttons">
                ${item.dirOptions
                  .map(
                    (d) => `
                    <button type="button" class="search-dir-btn" data-open-search-idx="${idx}" data-open-bound="${escapeHtml(d.bound)}">
                      <span class="search-dir-label">${escapeHtml(state.lang === 'zh' ? d.labelTc : d.labelEn)}</span>
                      <span class="search-dir-arrow" aria-hidden="true">›</span>
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </article>
          `;
        }

        return `
          <article class="eta-card" style="cursor:pointer;" data-open-search-idx="${idx}">
            <div class="eta-card-top" style="align-items:center;">
              <div class="eta-card-left" style="align-items:center;">
                <div class="op-badge-col">
                  <span class="op-badge op-${escapeHtml(item.operator)}" style="${badgeStyle}">${escapeHtml(item.route)}</span>
                  <span class="op-tag-text">${escapeHtml(getOperatorLabel(item.operator))}</span>
                </div>
                <div class="stop-copy">
                  <div class="stop-name">${escapeHtml(title)}</div>
                  <div class="stop-dest">${escapeHtml(sub)}</div>
                  ${distM != null ? `<div class="stop-meta-line tabular-nums">📍 ${formatDist(distM)}</div>` : ''}
                </div>
              </div>
              <span class="search-arrow-chevron" aria-hidden="true">›</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ---- Route Stops & Nearest-Stop Picker Modal (Mobile-First Hero + Scannable Stops) ----
  async function openRouteModal(routeItem) {
    state.modalRoute = routeItem;
    state.modalDirections = [];
    state.modalActiveDirIdx = 0;
    state.modalStops = [];
    state.modalSelectedKey = null;
    state.modalStopsEtas = {};
    state.modalLoading = true;

    const backdrop = document.getElementById('routeModalBackdrop');
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderModal();

    try {
      if (routeItem.operator === 'MTR') {
        const lineObj = DATA.MTR_LINES[routeItem.line];
        const stObj = DATA.MTR_STATIONS.find((s) => s.line === routeItem.line && s.sta === routeItem.sta);
        const [downEtas, upEtas] = await Promise.all([
          API.fetchMtrEta(routeItem.line, routeItem.sta, 'DOWN'),
          API.fetchMtrEta(routeItem.line, routeItem.sta, 'UP')
        ]);
        const stDist = getDistanceTo(stObj.lat, stObj.lng);
        state.modalStops = [
          {
            key: `mtr-${routeItem.line}-${routeItem.sta}-DOWN`,
            seq: 1,
            dir: 'DOWN',
            isNearest: true,
            dist: stDist,
            nameTc: `港鐵 ${stObj.nameTc}站 · ${lineObj.downDestTc}`,
            nameEn: `MTR ${stObj.nameEn} Stn · ${lineObj.downDestEn}`,
            stopNameTc: `港鐵 ${stObj.nameTc}站`,
            stopNameEn: `MTR ${stObj.nameEn} Station`,
            destTc: `${lineObj.nameTc} · ${lineObj.downDestTc}`,
            destEn: `${lineObj.nameEn} · ${lineObj.downDestEn}`,
            lat: stObj.lat,
            lng: stObj.lng
          },
          {
            key: `mtr-${routeItem.line}-${routeItem.sta}-UP`,
            seq: 2,
            dir: 'UP',
            isNearest: false,
            dist: stDist,
            nameTc: `港鐵 ${stObj.nameTc}站 · ${lineObj.upDestTc}`,
            nameEn: `MTR ${stObj.nameEn} Stn · ${lineObj.upDestEn}`,
            stopNameTc: `港鐵 ${stObj.nameTc}站`,
            stopNameEn: `MTR ${stObj.nameEn} Station`,
            destTc: `${lineObj.nameTc} · ${lineObj.upDestTc}`,
            destEn: `${lineObj.nameEn} · ${lineObj.upDestEn}`,
            lat: stObj.lat,
            lng: stObj.lng
          }
        ];
        state.modalStopsEtas[state.modalStops[0].key] = downEtas;
        state.modalStopsEtas[state.modalStops[1].key] = upEtas;
        state.modalSelectedKey = state.modalStops[0].key;
        state.modalDirections = [];
        state.modalLoading = false;
        renderModal();
        return;
      }

      if (routeItem.operator === 'GMB') {
        if (routeItem.route.toUpperCase() === '80M' && routeItem.region === 'KLN') {
          state.modalDirections = [
            {
              routeId: 2001557,
              routeSeq: 1,
              labelTc: '君頤峰 ↔ 佐敦站 (循環線)',
              labelEn: 'Parc Palais ↔ Jordan Stn (Circular)',
              destTc: '循環線 · 佐敦站 / 君頤峰',
              destEn: 'Circular · Jordan Stn / Parc Palais'
            }
          ];
        } else {
          const variants = await API.fetchGmbRouteDetails(routeItem.region, routeItem.route);
          const primary = variants[0];
          if (primary && Array.isArray(primary.directions)) {
            state.modalDirections = primary.directions.map((d) => ({
              routeId: primary.route_id,
              routeSeq: d.route_seq,
              labelTc: `往 ${d.dest_tc}`,
              labelEn: `To ${d.dest_en}`,
              destTc: `往 ${d.dest_tc}`,
              destEn: `To ${d.dest_en}`
            }));
          }
        }
      } else if (routeItem.operator === 'KMB' || routeItem.operator === 'JOINT') {
        const dirs = [];
        if (routeItem.directions && routeItem.directions.O) {
          const o = routeItem.directions.O;
          dirs.push({
            bound: 'O',
            dirParam: 'outbound',
            serviceType: routeItem.serviceType || '1',
            labelTc: `往 ${o.destTc}`,
            labelEn: `To ${o.destEn}`,
            destTc: `往 ${o.destTc}`,
            destEn: `To ${o.destEn}`
          });
        }
        if (routeItem.directions && routeItem.directions.I) {
          const i = routeItem.directions.I;
          dirs.push({
            bound: 'I',
            dirParam: 'inbound',
            serviceType: routeItem.serviceType || '1',
            labelTc: `往 ${i.destTc}`,
            labelEn: `To ${i.destEn}`,
            destTc: `往 ${i.destTc}`,
            destEn: `To ${i.destEn}`
          });
        }
        state.modalDirections = dirs;
      } else if (routeItem.operator === 'CTB') {
        state.modalDirections = [
          {
            bound: 'O',
            dirParam: 'outbound',
            labelTc: `往 ${routeItem.destTc}`,
            labelEn: `To ${routeItem.destEn}`,
            destTc: `往 ${routeItem.destTc}`,
            destEn: `To ${routeItem.destEn}`
          },
          {
            bound: 'I',
            dirParam: 'inbound',
            labelTc: `往 ${routeItem.origTc}`,
            labelEn: `To ${routeItem.origEn}`,
            destTc: `往 ${routeItem.origTc}`,
            destEn: `To ${routeItem.origEn}`
          }
        ];
      }

      // Open directly on the direction the user chose in search results!
      let startIdx = 0;
      if (routeItem.initialBound && state.modalDirections.length > 1) {
        const foundIdx = state.modalDirections.findIndex((d) => d.bound === routeItem.initialBound);
        if (foundIdx >= 0) startIdx = foundIdx;
      }
      await loadModalDirectionStops(startIdx);
    } catch {
      state.modalLoading = false;
      renderModal();
    }
  }

  function computeModalUpstreamBus(targetStop) {
    if (!targetStop || !state.modalLiveBuses.length) return null;
    const upstream = state.modalLiveBuses
      .filter((b) => b.nextSeq <= targetStop.seq)
      .sort((a, b) => b.lastPassedSeq - a.lastPassedSeq)[0];
    if (!upstream) return null;
    const lastStopObj = state.modalStops.find((s) => s.seq === upstream.lastPassedSeq);
    return {
      ...upstream,
      stopsAway: Math.max(0, targetStop.seq - upstream.lastPassedSeq),
      lastStopTc: lastStopObj ? lastStopObj.nameTc : `#${upstream.lastPassedSeq}`,
      lastStopEn: lastStopObj ? lastStopObj.nameEn : `#${upstream.lastPassedSeq}`
    };
  }

  async function loadModalDirectionStops(dirIdx) {
    state.modalActiveDirIdx = dirIdx;
    state.modalLoading = true;
    state.modalStops = [];
    state.modalSelectedKey = null;
    state.modalStopsEtas = {};
    state.modalLiveBuses = [];
    state.modalUpstreamBus = null;
    renderModal();

    const routeItem = state.modalRoute;
    const dir = state.modalDirections[dirIdx];
    if (!routeItem || !dir) {
      state.modalLoading = false;
      renderModal();
      return;
    }

    try {
      let stops = [];
      let routeLive = null;

      if (routeItem.operator === 'GMB') {
        stops = await API.fetchGmbRouteStopsWithCoords(dir.routeId, dir.routeSeq);
      } else if (routeItem.operator === 'KMB' || routeItem.operator === 'JOINT') {
        // Fetch all stops + ALL live GPS positions for the entire route in parallel!
        const [kmbStops, livePos] = await Promise.all([
          API.fetchKmbRouteStopsWithCoords(routeItem.route, dir.dirParam, dir.serviceType),
          API.fetchKmbRouteLivePositions(routeItem.route, dir.bound, dir.serviceType).catch(() => null)
        ]);
        stops = kmbStops;
        routeLive = livePos;
      } else if (routeItem.operator === 'CTB') {
        stops = await API.fetchCtbRouteStopsWithCoords(routeItem.route, dir.dirParam);
      }

      // Compute distance from GPS and find nearest stop (keeping natural route order in the list!)
      let nearestIdx = 0;
      let minDist = Infinity;
      stops.forEach((st, idx) => {
        st.dist = getDistanceTo(st.lat, st.lng);
        st.key = `${routeItem.operator}-${routeItem.route}-${dir.bound || dir.routeSeq}-${st.stopId}-${st.seq}`;
        if (st.dist != null && st.dist < minDist) {
          minDist = st.dist;
          nearestIdx = idx;
        }
        // Pre-populate real GPS ETAs for EVERY stop on KMB / Joint routes immediately!
        if (routeLive && routeLive.gpsBySeq) {
          state.modalStopsEtas[st.key] = routeLive.gpsBySeq[st.seq] || [];
        }
      });

      if (routeLive && routeLive.liveBuses) {
        state.modalLiveBuses = routeLive.liveBuses;
      }

      state.modalStops = stops;

      if (stops[nearestIdx]) {
        stops[nearestIdx].isNearest = true;
        state.modalSelectedKey = stops[nearestIdx].key;
        state.modalUpstreamBus = computeModalUpstreamBus(stops[nearestIdx]);
      }

      state.modalLoading = false;
      renderModal();

      // For Joint routes (merge CTB live GPS too), GMB, or CTB-only routes, fetch live ETA + upstream bus!
      if (stops[nearestIdx]) {
        if (routeItem.operator !== 'KMB' || !routeLive) {
          await fetchModalStopEta(stops[nearestIdx]);
        }
      }
    } catch {
      state.modalLoading = false;
      renderModal();
    }
  }

  async function fetchModalStopEta(stop) {
    const routeItem = state.modalRoute;
    const dir = state.modalDirections[state.modalActiveDirIdx];
    if (!routeItem) return;
    if (routeItem.operator === 'MTR') {
      state.modalSelectedKey = stop.key;
      state.modalUpstreamBus = null;
      renderModal();
      return;
    }
    if (!dir) return;

    state.modalSelectedKey = stop.key;
    state.modalUpstreamBus = computeModalUpstreamBus(stop);
    const hasPreloaded = Array.isArray(state.modalStopsEtas[stop.key]);
    if (!hasPreloaded) {
      state.modalStopsEtas[stop.key] = 'loading';
    }
    renderModal();

    try {
      let etas = [];
      if (routeItem.operator === 'GMB') {
        etas = await API.fetchGmbRouteStopEta(dir.routeId, dir.routeSeq, stop.seq, false, true);
      } else if (routeItem.operator === 'JOINT') {
        etas = await API.fetchJointBusEta(stop.stopId, routeItem.route, dir.serviceType, dir.bound, stop.lat, stop.lng);
      } else if (routeItem.operator === 'KMB') {
        etas = await API.fetchKmbEta(stop.stopId, routeItem.route, dir.serviceType, dir.bound);
      } else if (routeItem.operator === 'CTB') {
        const [ctbEtas, ctbUpstream] = await Promise.all([
          API.fetchCtbEta(stop.stopId, routeItem.route, dir.bound),
          API.locateCtbUpstreamBus(routeItem.route, dir.bound, state.modalStops, stop.seq)
        ]);
        etas = ctbEtas;
        if (ctbUpstream) {
          state.modalUpstreamBus = ctbUpstream;
          state.modalLiveBuses = [ctbUpstream];
        }
      }
      state.modalStopsEtas[stop.key] = etas;
    } catch {
      if (!hasPreloaded) state.modalStopsEtas[stop.key] = [];
    }
    renderModal();
  }

  function closeModal() {
    document.getElementById('routeModalBackdrop').classList.add('hidden');
    document.body.style.overflow = '';
    state.modalRoute = null;
  }

  function buildPinObjectFromModalStop(stop) {
    const routeItem = state.modalRoute;
    const dir = state.modalDirections[state.modalActiveDirIdx];

    if (routeItem.operator === 'MTR') {
      return {
        id: stop.key,
        operator: 'MTR',
        route: routeItem.line,
        line: routeItem.line,
        sta: routeItem.sta,
        dir: stop.dir,
        stopNameTc: stop.stopNameTc,
        stopNameEn: stop.stopNameEn,
        destTc: stop.destTc,
        destEn: stop.destEn,
        lat: stop.lat,
        lng: stop.lng,
        presets: []
      };
    }

    if (routeItem.operator === 'GMB') {
      return {
        id: `gmb-${dir.routeId}-${dir.routeSeq}-${stop.seq}`,
        operator: 'GMB',
        route: routeItem.route,
        region: routeItem.region,
        routeId: dir.routeId,
        routeSeq: dir.routeSeq,
        stopSeq: stop.seq,
        stopId: stop.stopId,
        stopNameTc: stop.nameTc,
        stopNameEn: stop.nameEn,
        destTc: dir.destTc,
        destEn: dir.destEn,
        lat: stop.lat,
        lng: stop.lng,
        presets: []
      };
    }

    if (routeItem.operator === 'KMB' || routeItem.operator === 'JOINT') {
      return {
        id: `${routeItem.operator.toLowerCase()}-${routeItem.route}-${dir.bound}-${stop.stopId}`,
        operator: routeItem.operator,
        route: routeItem.route,
        serviceType: dir.serviceType || '1',
        bound: dir.bound,
        stopId: stop.stopId,
        stopNameTc: stop.nameTc,
        stopNameEn: stop.nameEn,
        destTc: dir.destTc,
        destEn: dir.destEn,
        lat: stop.lat,
        lng: stop.lng,
        presets: []
      };
    }

    return {
      id: `ctb-${routeItem.route}-${dir.bound}-${stop.stopId}`,
      operator: 'CTB',
      route: routeItem.route,
      bound: dir.bound,
      stopId: stop.stopId,
      stopNameTc: stop.nameTc,
      stopNameEn: stop.nameEn,
      destTc: dir.destTc,
      destEn: dir.destEn,
      lat: stop.lat,
      lng: stop.lng,
      presets: []
    };
  }

  function togglePinFromModal(stopKey, presetId) {
    const stop = state.modalStops.find((s) => s.key === stopKey);
    if (!stop) return;
    const candidate = buildPinObjectFromModalStop(stop);
    const existing = state.pins.find((p) => p.id === candidate.id);
    const strings = t();
    const presetTab = strings.tabs.find((tb) => tb.id === presetId);
    const presetName = presetTab ? presetTab.label : presetId;

    if (existing) {
      if (existing.presets.includes(presetId)) {
        existing.presets = existing.presets.filter((x) => x !== presetId);
        if (existing.presets.length === 0) {
          state.pins = state.pins.filter((p) => p.id !== existing.id);
        }
        showToast(strings.toastUnpinned(`${candidate.operator} ${candidate.route}`));
      } else {
        existing.presets.push(presetId);
        showToast(strings.toastPinned(`${candidate.operator} ${candidate.route}`, presetName));
      }
    } else {
      candidate.presets = [presetId];
      state.pins.unshift(candidate);
      const cachedEtas = state.modalStopsEtas[stopKey];
      state.pinBusPos[candidate.id] = computeModalUpstreamBus(stop);
      if (Array.isArray(cachedEtas)) {
        state.pinEtas[candidate.id] = cachedEtas;
      } else {
        API.fetchPinEta(candidate).then((etas) => {
          state.pinEtas[candidate.id] = etas;
          renderAll();
        });
      }
      showToast(strings.toastPinned(`${candidate.operator} ${candidate.route}`, presetName));
    }

    savePins();
    renderModal();
    renderAll();
  }

  function renderModal() {
    const routeItem = state.modalRoute;
    if (!routeItem) return;
    const strings = t();

    const badge = document.getElementById('routeModalBadge');
    badge.className = `op-badge op-${routeItem.operator}`;
    badge.style.cssText = routeItem.color ? `background:${routeItem.color};color:#fff;` : '';
    badge.textContent = routeItem.route;

    const dir = state.modalDirections[state.modalActiveDirIdx];
    document.getElementById('routeModalTitle').textContent = dir
      ? state.lang === 'zh'
        ? dir.labelTc
        : dir.labelEn
      : state.lang === 'zh'
      ? routeItem.titleTc
      : routeItem.titleEn;

    document.getElementById('routeModalSubtitle').textContent =
      routeItem.operator === 'JOINT'
        ? state.lang === 'zh'
          ? '九巴 / 城巴聯營 · 已自動合併最快班次'
          : 'KMB + Citybus Joint · Combined live arrivals'
        : state.lang === 'zh'
        ? routeItem.subtitleTc
        : routeItem.subtitleEn;

    // Compact direction switcher bar (only shown if route has 2 directions)
    const dirBar = document.getElementById('routeModalDirSwitch');
    if (state.modalDirections.length > 1) {
      dirBar.classList.remove('hidden');
      dirBar.innerHTML = state.modalDirections
        .map(
          (d, idx) => `
          <button type="button" class="mini-pill-btn ${idx === state.modalActiveDirIdx ? 'active' : ''}" data-modal-dir="${idx}" style="flex:1;padding:8px 10px;text-align:center;">
            ${escapeHtml(state.lang === 'zh' ? d.labelTc : d.labelEn)}
          </button>
        `
        )
        .join('');
    } else {
      dirBar.classList.add('hidden');
      dirBar.innerHTML = '';
    }

    const body = document.getElementById('routeModalBody');
    if (state.modalLoading) {
      body.innerHTML = `
        <div class="empty-state">${escapeHtml(strings.loadingStops)}</div>
        <div class="skeleton" style="height:120px;border-radius:16px;"></div>
        <div class="skeleton" style="height:48px;"></div>
        <div class="skeleton" style="height:48px;"></div>
      `;
      return;
    }

    if (!state.modalStops.length) {
      body.innerHTML = `<div class="empty-state">${escapeHtml(strings.noEta)}</div>`;
      return;
    }

    // 1) Prominent Selected / Nearest Stop HERO Card (Station + Live ETA front and center!)
    const activeStop =
      state.modalStops.find((s) => s.key === state.modalSelectedKey) || state.modalStops[0];
    const activeEtasState = state.modalStopsEtas[activeStop.key];
    const activeLoading = activeEtasState === 'loading' || activeEtasState === undefined;
    const activeEtas = Array.isArray(activeEtasState) ? activeEtasState : [];
    const activeName = state.lang === 'zh' ? activeStop.nameTc : activeStop.nameEn;
    const activeWalkM = walkMinutes(activeStop.dist);

    const candidatePin = buildPinObjectFromModalStop(activeStop);
    const existingPin = state.pins.find((p) => p.id === candidatePin.id);
    const inHome = Boolean(existingPin && existingPin.presets.includes('from_home'));
    const inReturn = Boolean(existingPin && existingPin.presets.includes('going_home'));

    const walkMapUrl =
      activeStop.lat != null && activeStop.lng != null
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${activeStop.lat},${activeStop.lng}`)}&travelmode=walking`
        : null;

    const heroHtml = `
      <section class="modal-focus-hero">
        <div class="modal-focus-top">
          <span class="modal-focus-badge">
            ${activeStop.isNearest ? escapeHtml(strings.nearestBadge) : `📍 ${escapeHtml(strings.selectedStopLabel)} #${activeStop.seq}`}
            ${activeStop.dist != null ? ` · ${formatDist(activeStop.dist)} (${activeWalkM}${strings.minUnit})` : ''}
          </span>
          ${walkMapUrl
            ? `<a href="${walkMapUrl}" target="_blank" rel="noopener noreferrer" class="modal-nav-pill">${escapeHtml(strings.navStopBtn)} ↗</a>`
            : ''}
        </div>

        <h3 class="modal-focus-stop-name">${escapeHtml(activeName)}</h3>

        <div class="modal-focus-eta-band">
          <div class="modal-focus-eta-left">
            ${renderPrimaryEtaBlock(activeEtas, activeLoading)}
          </div>
          <div class="modal-focus-eta-right">
            ${renderSecondaryEtaChips(activeEtas, activeLoading)}
          </div>
        </div>

        ${state.modalUpstreamBus ? formatBusLocationBanner(state.modalUpstreamBus) : ''}

        <div class="modal-focus-actions">
          <button type="button" class="modal-thumb-btn ${inHome ? 'active' : ''}" data-pin-stop="${escapeHtml(activeStop.key)}" data-pin-preset="from_home">
            ${escapeHtml(inHome ? strings.pinnedHome : strings.pinHome)}
          </button>
          <button type="button" class="modal-thumb-btn ${inReturn ? 'active' : ''}" data-pin-stop="${escapeHtml(activeStop.key)}" data-pin-preset="going_home">
            ${escapeHtml(inReturn ? strings.pinnedReturn : strings.pinReturn)}
          </button>
        </div>
      </section>
    `;

    // 2) Clean, Scannable List of All Stops (shows live GPS ETAs + exact '剛過此站' live bus markers!)
    const passedSeqs = new Set((state.modalLiveBuses || []).map((b) => b.lastPassedSeq));
    const listRowsHtml = state.modalStops
      .map((st) => {
        const isSelected = st.key === activeStop.key;
        const isBusJustPassed = passedSeqs.has(st.seq);
        const stName = state.lang === 'zh' ? st.nameTc : st.nameEn;
        const stEtas = Array.isArray(state.modalStopsEtas[st.key]) ? state.modalStopsEtas[st.key] : null;
        const firstEta = stEtas && stEtas[0] ? stEtas[0] : null;

        let rightHtml = `<span class="modal-row-chevron">›</span>`;
        if (firstEta) {
          const txt = firstEta.min <= 1 ? (state.lang === 'zh' ? '將到' : 'Due') : `${firstEta.min}${strings.minUnit}`;
          rightHtml = `<span class="source-badge is-gps tabular-nums">● ${escapeHtml(txt)}</span>`;
        } else if (stEtas !== null) {
          rightHtml = `<span class="modal-row-chevron">—</span>`;
        }

        return `
          <button type="button" class="modal-stop-row ${isSelected ? 'is-selected' : ''} ${isBusJustPassed ? 'has-bus-passed' : ''}" data-load-modal-stop="${escapeHtml(st.key)}">
            <span class="modal-row-seq tabular-nums">${isBusJustPassed ? '🚌' : st.seq}</span>
            <span class="modal-row-main">
              <span class="modal-row-name">${escapeHtml(stName)}</span>
              <span class="modal-row-meta tabular-nums">
                ${st.dist != null ? formatDist(st.dist) : ''}
                ${st.isNearest ? ` · <strong class="nearest-tag">${escapeHtml(strings.nearestBadge)}</strong>` : ''}
                ${isBusJustPassed ? ` <span class="bus-here-tag">${escapeHtml(strings.busJustPassedTag)}</span>` : ''}
              </span>
            </span>
            <span class="modal-row-right">${rightHtml}</span>
          </button>
        `;
      })
      .join('');

    body.innerHTML = `
      ${heroHtml}
      <div class="modal-list-heading">${escapeHtml(strings.otherStopsTitle(state.modalStops.length))}</div>
      <div class="modal-stop-list">${listRowsHtml}</div>
    `;
  }

  // ---- Master Render ----
  function renderAll() {
    const strings = t();

    // Static text & labels
    document.getElementById('appTitle').textContent = strings.appTitle;
    document.getElementById('langToggleBtn').textContent = strings.langBtn;
    document.getElementById('routeSearchInput').placeholder = strings.searchPlaceholder;
    document.getElementById('quickChipsLabel').textContent = strings.quickChipsLabel;
    document.getElementById('legendGpsLabel').textContent = strings.legendGpsOnly;
    document.getElementById('footerApiCredit').textContent = `${strings.footerCredit} · v11`;
    document.getElementById('manageDataBtn').textContent = strings.resetBtn;

    updateHeaderMeta();
    renderWeather();
    renderGpsBar();

    // Render Preset Tabs
    const tabsEl = document.getElementById('presetTabs');
    tabsEl.innerHTML = strings.tabs
      .map((tab) => {
        const active = state.activeTab === tab.id;
        let count = 0;
        if (tab.id === 'from_home') count = state.pins.filter((p) => p.presets.includes('from_home')).length + 1;
        else if (tab.id === 'going_home') count = state.pins.filter((p) => p.presets.includes('going_home')).length + 1;
        else if (tab.id === 'go_to') count = 4;
        else count = state.pins.length + 1;

        return `
          <button type="button" role="tab" aria-selected="${active}" class="preset-tab ${active ? 'active' : ''}" data-tab="${tab.id}">
            <span>${escapeHtml(tab.label)}</span>
            <span class="tab-count tabular-nums">${count}</span>
          </button>
        `;
      })
      .join('');

    // Search view vs Dashboard view
    renderSearchView();
    if (state.searchQuery.trim().length > 0) return;

    // Go To Destination Finder tab view
    if (state.activeTab === 'go_to') {
      document.getElementById('gmb80mHeroMount').innerHTML = '';
      document.getElementById('smartCatchMount').innerHTML = '';
      document.getElementById('cardsCountLabel').textContent = state.goToOptions.length
        ? strings.stopsCount(state.goToOptions.length)
        : '';
      renderGoToView();
      return;
    }

    // Dashboard view
    renderGmb80mHero();

    const visiblePins = getVisiblePinsForTab();
    renderSmartCatch(visiblePins);

    document.getElementById('cardsCountLabel').textContent = strings.stopsCount(visiblePins.length + 1);

    const cardsMount = document.getElementById('etaCardsMount');
    if (!visiblePins.length) {
      cardsMount.innerHTML = `<div class="empty-state">${escapeHtml(strings.emptyTab)}</div>`;
    } else {
      cardsMount.innerHTML = visiblePins.map((p) => renderPinCard(p)).join('');
    }
  }

  // ---- Search Debounce ----
  let searchDebounce = null;
  function handleSearchInput(val) {
    state.searchQuery = val;
    clearTimeout(searchDebounce);
    if (!val.trim()) {
      state.searchResults = [];
      state.searchLoading = false;
      renderAll();
      return;
    }

    state.searchLoading = true;
    renderSearchView();

    const myToken = ++state.searchToken;
    searchDebounce = setTimeout(async () => {
      try {
        const results = await API.searchAllRoutes(val);
        if (myToken !== state.searchToken) return;
        state.searchResults = results;
      } catch {
        if (myToken !== state.searchToken) return;
        state.searchResults = [];
      } finally {
        if (myToken === state.searchToken) {
          state.searchLoading = false;
          renderSearchView();
        }
      }
    }, 220);
  }

  // ---- Event Wiring ----
  function bindEvents() {
    // Theme toggle
    document.getElementById('themeToggleBtn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      saveStorage(STORAGE_KEYS.theme, state.theme);
      applyTheme();
    });

    // Language toggle
    document.getElementById('langToggleBtn').addEventListener('click', () => {
      state.lang = state.lang === 'zh' ? 'en' : 'zh';
      saveStorage(STORAGE_KEYS.lang, state.lang);
      document.documentElement.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
      refreshWeather();
      renderAll();
      if (state.modalRoute) renderModal();
    });

    // Weather pill drawer
    document.getElementById('weatherPillBtn').addEventListener('click', (e) => {
      state.weatherDrawerOpen = !state.weatherDrawerOpen;
      document.getElementById('weatherDrawer').classList.toggle('hidden', !state.weatherDrawerOpen);
      e.currentTarget.setAttribute('aria-expanded', String(state.weatherDrawerOpen));
    });

    // Manual refresh
    document.getElementById('refreshBtn').addEventListener('click', () => {
      refreshAllLiveData(true);
      refreshWeather();
    });

    // GPS Locate button
    document.getElementById('gpsLocateBtn').addEventListener('click', () => {
      requestDeviceGps(true);
    });

    // Search input & clear
    const searchInput = document.getElementById('routeSearchInput');
    searchInput.addEventListener('input', (e) => handleSearchInput(e.target.value));
    document.getElementById('clearSearchBtn').addEventListener('click', () => {
      searchInput.value = '';
      handleSearchInput('');
    });
    document.getElementById('exitSearchBtn').addEventListener('click', () => {
      searchInput.value = '';
      handleSearchInput('');
    });

    // Quick search chips
    document.getElementById('quickChipsRow').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-search]');
      if (!btn) return;
      const q = btn.dataset.search;
      searchInput.value = q;
      handleSearchInput(q);
    });

    // Reset defaults
    document.getElementById('manageDataBtn').addEventListener('click', () => {
      state.pins = cloneDefaultPins();
      savePins();
      showToast(t().toastReset);
      refreshAllLiveData(false);
    });

    // Modal close
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('routeModalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'routeModalBackdrop') closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.modalRoute) closeModal();
    });

    // Delegated clicks across tabs, hero, cards, search results & modal
    document.addEventListener('click', (e) => {
      // Preset tab click
      const tabBtn = e.target.closest('[data-tab]');
      if (tabBtn) {
        state.activeTab = tabBtn.dataset.tab;
        if (state.activeTab === 'from_home') state.gmb80mFocusSeq = 1;
        else if (state.activeTab === 'going_home') state.gmb80mFocusSeq = 4;
        else if (state.activeTab === 'nearby') focusNearest80mStop();
        else if (state.activeTab === 'go_to') {
          if (!state.goToHub && !state.goToLoading) {
            runGoToDestination(state.goToSelectedHubId || 'tst');
            return;
          }
        }
        renderAll();
        return;
      }

      // Go To Hub button click
      const gotoHubBtn = e.target.closest('[data-goto-hub]');
      if (gotoHubBtn) {
        runGoToDestination(gotoHubBtn.dataset.gotoHub);
        return;
      }

      // Go To Pin button click
      const gotoPinBtn = e.target.closest('[data-goto-pin]');
      if (gotoPinBtn) {
        e.stopPropagation();
        pinGoToOption(gotoPinBtn.dataset.gotoPin, gotoPinBtn.dataset.gotoPreset);
        return;
      }

      // Go To Map external link click — let link open normally without toggling card
      if (e.target.closest('.goto-map-link')) {
        return;
      }

      // Go To Card tap to expand / collapse step-by-step instructions
      const gotoToggleCard = e.target.closest('[data-goto-toggle]');
      if (gotoToggleCard) {
        const id = gotoToggleCard.dataset.gotoToggle;
        state.goToExpandedId = state.goToExpandedId === id ? null : id;
        renderGoToView();
        return;
      }

      // GMB 80M focus stop switch (buttons or timeline rows)
      const seqEl = e.target.closest('[data-80m-seq]');
      if (seqEl) {
        state.gmb80mFocusSeq = Number(seqEl.dataset['80mSeq']);
        renderAll();
        return;
      }

      // Toggle 80M 7-stop timeline
      if (e.target.closest('#toggle80mLoopBtn')) {
        state.gmb80mLoopExpanded = !state.gmb80mLoopExpanded;
        renderGmb80mHero();
        return;
      }

      // Toggle 80M 1-bus vs 2-bus hourly pattern drawer
      if (e.target.closest('#toggle80mPatternBtn')) {
        state.gmb80mPatternOpen = !state.gmb80mPatternOpen;
        renderGmb80mHero();
        return;
      }

      const patternDayBtn = e.target.closest('[data-pattern-day]');
      if (patternDayBtn) {
        state.gmb80mPatternDayType = patternDayBtn.dataset.patternDay;
        renderGmb80mHero();
        return;
      }

      // Smart Catch Compare toggle
      if (e.target.closest('#toggleSmartCompareBtn')) {
        state.compareOpen = !state.compareOpen;
        renderAll();
        return;
      }

      // Anchor switch in GPS bar
      const anchorBtn = e.target.closest('[data-anchor]');
      if (anchorBtn) {
        selectAnchor(anchorBtn.dataset.anchor);
        return;
      }

      if (e.target.closest('#barRequestGpsBtn')) {
        requestDeviceGps(true);
        return;
      }

      // Remove pinned stop card
      const remBtn = e.target.closest('[data-remove-pin]');
      if (remBtn) {
        const id = remBtn.dataset.removePin;
        const found = state.pins.find((p) => p.id === id);
        state.pins = state.pins.filter((p) => p.id !== id);
        savePins();
        if (found) showToast(t().toastUnpinned(`${found.operator} ${found.route}`));
        renderAll();
        return;
      }

      // Open search result in modal (directly on the direction button tapped!)
      const searchCard = e.target.closest('[data-open-search-idx]');
      if (searchCard) {
        const idx = Number(searchCard.dataset.openSearchIdx);
        const item = state.searchResults[idx];
        if (item) {
          const chosenBound = searchCard.dataset.openBound || item.initialBound || null;
          openRouteModal({ ...item, initialBound: chosenBound });
        }
        return;
      }

      // Modal direction switcher
      const modalDirBtn = e.target.closest('[data-modal-dir]');
      if (modalDirBtn) {
        loadModalDirectionStops(Number(modalDirBtn.dataset.modalDir));
        return;
      }

      // Modal pin stop to preset
      const pinBtn = e.target.closest('[data-pin-stop]');
      if (pinBtn) {
        togglePinFromModal(pinBtn.dataset.pinStop, pinBtn.dataset.pinPreset);
        return;
      }

      // Modal tap stop to fetch live ETA
      const loadStopEl = e.target.closest('[data-load-modal-stop]');
      if (loadStopEl) {
        const key = loadStopEl.dataset.loadModalStop;
        const stop = state.modalStops.find((s) => s.key === key);
        if (stop) fetchModalStopEta(stop);
        return;
      }
    });

    // Custom Go To destination form submit
    document.addEventListener('submit', (e) => {
      if (e.target && e.target.id === 'goToCustomForm') {
        e.preventDefault();
        const input = document.getElementById('goToCustomInput');
        if (input && input.value.trim()) {
          runGoToDestination(input.value.trim());
        }
      }
    });

    // Auto-refresh immediately when returning to the PWA on mobile
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshAllLiveData(false);
      }
    });
  }

  // ---- Service Worker Registration (auto-reload cleanly when new version activates) ----
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && /^https?:/.test(window.location.protocol)) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!reloaded) {
          reloaded = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    }
  }

  // ---- Boot ----
  function init() {
    applyTheme();
    document.documentElement.lang = state.lang === 'zh' ? 'zh-Hant' : 'en';
    bindEvents();
    renderAll();

    // Fetch live ETAs + HKO Weather + cloud 80M pattern immediately on boot
    refreshAllLiveData(false);
    refreshWeather();
    loadCloud80mPattern();
    registerServiceWorker();

    // Auto-request phone GPS by default (quietly, falling back to anchor if denied/desktop)
    requestDeviceGps(false);

    // Pre-warm KMB/CTB/GMB catalogs in background so route & stop selection feels instant
    setTimeout(() => API.prewarmCatalogs(), 1200);

    // 1-second tick for 30s auto-refresh ring & countdown
    setInterval(() => {
      if (state.isRefreshing) return;
      state.countdown -= 1;
      if (state.countdown <= 0) {
        refreshAllLiveData(false);
      } else {
        updateHeaderMeta();
      }
    }, 1000);

    // Refresh HKO weather every 10 minutes
    setInterval(refreshWeather, 10 * 60 * 1000);
  }

  init();
})();
