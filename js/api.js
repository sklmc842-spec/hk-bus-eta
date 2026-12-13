/* ==========================================================================
   HK ETA · Official Hong Kong Open-Data Live API Layer
   - GMB:     https://data.etagmb.gov.hk
   - KMB:     https://data.etabus.gov.hk/v1/transport/kmb
   - Citybus: https://rt.data.gov.hk/v2/transport/citybus
   - MTR:     https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php
   - HKO:     https://data.weather.gov.hk/weatherAPI/opendata/weather.php
   ========================================================================== */

window.HK_API = (() => {
  const GMB_BASE = 'https://data.etagmb.gov.hk';
  const KMB_BASE = 'https://data.etabus.gov.hk/v1/transport/kmb';
  const CTB_BASE = 'https://rt.data.gov.hk/v2/transport/citybus';
  const MTR_BASE = 'https://rt.data.gov.hk/v1/transport/mtr/getSchedule.php';
  const HKO_BASE = 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php';

  // In-memory catalog & stop caches
  const memCache = {
    kmbRoutes: null,
    kmbStopsMap: null,
    ctbRoutes: null,
    ctbStopsMap: new Map(),
    gmbRoutes: null,
    gmbStopCoordMap: new Map()
  };

  // Pre-seed GMB 80M coordinates so they never need extra lookups
  if (window.HK_DATA && window.HK_DATA.GMB_80M) {
    window.HK_DATA.GMB_80M.stops.forEach((s) => {
      memCache.gmbStopCoordMap.set(String(s.stopId), { lat: s.lat, lng: s.lng });
    });
  }

  // Tiny IndexedDB cache for large KMB/CTB/GMB route & stop catalogs (24h TTL)
  const IDB_NAME = 'hk_eta_catalog_cache_v1';
  const IDB_STORE = 'kv';
  const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

  function openIdb() {
    return new Promise((resolve) => {
      if (!('indexedDB' in window)) return resolve(null);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbGet(key) {
    const db = await openIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => {
          const record = req.result;
          if (!record || Date.now() - record.ts > CATALOG_TTL_MS) return resolve(null);
          resolve(record.value);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function idbSet(key, value) {
    const db = await openIdb();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ ts: Date.now(), value }, key);
    } catch {
      // Ignore storage failures gracefully
    }
  }

  async function fetchJson(url, timeoutMs = 9500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // Haversine distance in meters
  function distanceMeters(lat1, lng1, lat2, lng2) {
    if (
      lat1 == null || lng1 == null || lat2 == null || lng2 == null ||
      Number.isNaN(Number(lat1)) || Number.isNaN(Number(lat2))
    ) {
      return null;
    }
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(Number(lat2) - Number(lat1));
    const dLng = toRad(Number(lng2) - Number(lng1));
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(Number(lat1))) *
        Math.cos(toRad(Number(lat2))) *
        Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function formatClockFromIso(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  function minutesFromIso(isoStr) {
    if (!isoStr) return null;
    const ms = new Date(isoStr).getTime() - Date.now();
    if (Number.isNaN(ms)) return null;
    return Math.max(0, Math.round(ms / 60000));
  }

  // ---- 1. GMB (Green Minibus) ----
  function isGmbScheduled(item) {
    const en = (item.remarks_en || '').toLowerCase();
    const tc = item.remarks_tc || '';
    if (en.includes('scheduled') || tc.includes('未開出') || tc.includes('原定')) {
      return true;
    }
    return false;
  }

  async function fetchGmbRouteStopEta(routeId, routeSeq, stopSeq, withMeta = false) {
    const json = await fetchJson(`${GMB_BASE}/eta/route-stop/${routeId}/${routeSeq}/${stopSeq}`);
    const list = (json && json.data && Array.isArray(json.data.eta)) ? json.data.eta : [];
    const generatedAt = json && json.generated_timestamp ? json.generated_timestamp : null;
    const etas = list.slice(0, 3).map((item) => {
      const scheduled = isGmbScheduled(item);
      const min = typeof item.diff === 'number' ? Math.max(0, item.diff) : minutesFromIso(item.timestamp);
      return {
        min,
        clock: formatClockFromIso(item.timestamp),
        timestampMs: item.timestamp ? new Date(item.timestamp).getTime() : null,
        isGps: !scheduled,
        remarkTc: item.remarks_tc || '',
        remarkEn: item.remarks_en || ''
      };
    });
    return withMeta ? { etas, generatedAt } : etas;
  }

  async function fetchGmb80mAllStopsEta() {
    const stops = window.HK_DATA.GMB_80M.stops;
    const { routeId, routeSeq } = window.HK_DATA.GMB_80M;
    const results = await Promise.allSettled(
      stops.map((st) => fetchGmbRouteStopEta(routeId, routeSeq, st.stopSeq, true))
    );
    const map = {};
    let latestGeneratedAt = null;
    stops.forEach((st, idx) => {
      if (results[idx].status === 'fulfilled') {
        map[st.stopSeq] = results[idx].value.etas;
        if (results[idx].value.generatedAt && (!latestGeneratedAt || results[idx].value.generatedAt > latestGeneratedAt)) {
          latestGeneratedAt = results[idx].value.generatedAt;
        }
      } else {
        map[st.stopSeq] = [];
      }
    });
    return { etasBySeq: map, generatedAt: latestGeneratedAt };
  }

  async function getGmbRouteCatalog() {
    if (memCache.gmbRoutes) return memCache.gmbRoutes;
    const cached = await idbGet('gmb_routes');
    if (cached) {
      memCache.gmbRoutes = cached;
      return cached;
    }
    const json = await fetchJson(`${GMB_BASE}/route`);
    const routesObj = (json && json.data && json.data.routes) || {};
    const flat = [];
    ['KLN', 'HKI', 'NT'].forEach((region) => {
      const arr = routesObj[region] || [];
      arr.forEach((code) => {
        flat.push({ operator: 'GMB', region, route: String(code) });
      });
    });
    memCache.gmbRoutes = flat;
    idbSet('gmb_routes', flat);
    return flat;
  }

  async function fetchGmbRouteDetails(region, routeCode) {
    const json = await fetchJson(`${GMB_BASE}/route/${region}/${encodeURIComponent(routeCode)}`);
    const variants = (json && json.data) || [];
    return variants;
  }

  async function fetchGmbRouteStopsWithCoords(routeId, routeSeq) {
    // Fast path for GMB 80M
    if (Number(routeId) === 2001557 && Number(routeSeq) === 1) {
      return window.HK_DATA.GMB_80M.stops.map((s) => ({
        seq: s.stopSeq,
        stopId: s.stopId,
        nameTc: s.nameTc,
        nameEn: s.nameEn,
        lat: s.lat,
        lng: s.lng
      }));
    }

    const json = await fetchJson(`${GMB_BASE}/route-stop/${routeId}/${routeSeq}`);
    const stops = (json && json.data && json.data.route_stops) || [];

    // Fetch missing stop coordinates in bounded parallel batches
    const enriched = await Promise.all(
      stops.map(async (st) => {
        const key = String(st.stop_id);
        let coords = memCache.gmbStopCoordMap.get(key);
        if (!coords) {
          try {
            const sJson = await fetchJson(`${GMB_BASE}/stop/${st.stop_id}`, 6000);
            const wgs = sJson && sJson.data && sJson.data.coordinates && sJson.data.coordinates.wgs84;
            if (wgs) {
              coords = { lat: wgs.latitude, lng: wgs.longitude };
              memCache.gmbStopCoordMap.set(key, coords);
            }
          } catch {
            coords = null;
          }
        }
        return {
          seq: st.stop_seq,
          stopId: st.stop_id,
          nameTc: (st.name_tc || '').trim(),
          nameEn: (st.name_en || '').trim(),
          lat: coords ? coords.lat : null,
          lng: coords ? coords.lng : null
        };
      })
    );
    return enriched;
  }

  // ---- 2. KMB ----
  async function getKmbRouteCatalog() {
    if (memCache.kmbRoutes) return memCache.kmbRoutes;
    const cached = await idbGet('kmb_routes');
    if (cached) {
      memCache.kmbRoutes = cached;
      return cached;
    }
    const json = await fetchJson(`${KMB_BASE}/route/`);
    const raw = (json && json.data) || [];
    // Deduplicate by route + service_type = 1 preferred (keep outbound/inbound info)
    const grouped = new Map();
    raw.forEach((r) => {
      const key = `${r.route}_${r.service_type}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          operator: 'KMB',
          route: r.route,
          serviceType: r.service_type,
          directions: {}
        });
      }
      const entry = grouped.get(key);
      entry.directions[r.bound] = {
        bound: r.bound,
        dirParam: r.bound === 'O' ? 'outbound' : 'inbound',
        origTc: r.orig_tc,
        origEn: r.orig_en,
        destTc: r.dest_tc,
        destEn: r.dest_en
      };
    });
    const list = Array.from(grouped.values());
    memCache.kmbRoutes = list;
    idbSet('kmb_routes', list);
    return list;
  }

  async function getKmbStopsMap() {
    if (memCache.kmbStopsMap) return memCache.kmbStopsMap;
    const cached = await idbGet('kmb_stops_map');
    if (cached) {
      memCache.kmbStopsMap = cached;
      return cached;
    }
    const json = await fetchJson(`${KMB_BASE}/stop`, 12000);
    const raw = (json && json.data) || [];
    const map = {};
    raw.forEach((s) => {
      map[s.stop] = {
        nameTc: s.name_tc,
        nameEn: s.name_en,
        lat: Number(s.lat),
        lng: Number(s.long)
      };
    });
    memCache.kmbStopsMap = map;
    idbSet('kmb_stops_map', map);
    return map;
  }

  async function fetchKmbRouteStopsWithCoords(route, dirParam, serviceType = '1') {
    const [rsJson, stopsMap] = await Promise.all([
      fetchJson(`${KMB_BASE}/route-stop/${encodeURIComponent(route)}/${dirParam}/${serviceType}`),
      getKmbStopsMap()
    ]);
    const list = (rsJson && rsJson.data) || [];
    return list.map((item) => {
      const info = stopsMap[item.stop] || {};
      return {
        seq: Number(item.seq),
        stopId: item.stop,
        nameTc: info.nameTc || item.stop,
        nameEn: info.nameEn || item.stop,
        lat: info.lat ?? null,
        lng: info.lng ?? null
      };
    });
  }

  async function fetchKmbEta(stopId, route, serviceType = '1', bound = null) {
    const json = await fetchJson(`${KMB_BASE}/eta/${stopId}/${encodeURIComponent(route)}/${serviceType}`);
    const list = (json && json.data) || [];
    const filtered = list
      .filter((item) => item.eta && (!bound || item.dir === bound))
      .sort((a, b) => new Date(a.eta) - new Date(b.eta));

    return filtered.slice(0, 3).map((item) => {
      const rmkTc = item.rmk_tc || '';
      const rmkEn = item.rmk_en || '';
      const isSched = /原定|scheduled/i.test(`${rmkTc} ${rmkEn}`);
      return {
        min: minutesFromIso(item.eta),
        clock: formatClockFromIso(item.eta),
        isGps: !isSched,
        remarkTc: rmkTc,
        remarkEn: rmkEn
      };
    });
  }

  // ---- 3. Citybus (CTB v2) ----
  async function getCtbRouteCatalog() {
    if (memCache.ctbRoutes) return memCache.ctbRoutes;
    const cached = await idbGet('ctb_routes');
    if (cached) {
      memCache.ctbRoutes = cached;
      return cached;
    }
    const json = await fetchJson(`${CTB_BASE}/route/CTB`);
    const raw = (json && json.data) || [];
    const list = raw.map((r) => ({
      operator: 'CTB',
      route: r.route,
      origTc: r.orig_tc,
      origEn: r.orig_en,
      destTc: r.dest_tc,
      destEn: r.dest_en
    }));
    memCache.ctbRoutes = list;
    idbSet('ctb_routes', list);
    return list;
  }

  async function fetchCtbStopInfo(stopId) {
    if (memCache.ctbStopsMap.has(stopId)) return memCache.ctbStopsMap.get(stopId);
    try {
      const json = await fetchJson(`${CTB_BASE}/stop/${stopId}`, 6500);
      const d = json && json.data;
      if (!d) return null;
      const info = {
        nameTc: d.name_tc || stopId,
        nameEn: d.name_en || stopId,
        lat: Number(d.lat),
        lng: Number(d.long)
      };
      memCache.ctbStopsMap.set(stopId, info);
      return info;
    } catch {
      return null;
    }
  }

  async function fetchCtbRouteStopsWithCoords(route, dirParam) {
    const json = await fetchJson(`${CTB_BASE}/route-stop/CTB/${encodeURIComponent(route)}/${dirParam}`);
    const list = (json && json.data) || [];
    // Fetch stop metadata in batches of 10 to stay snappy and polite
    const results = [];
    const batchSize = 10;
    for (let i = 0; i < list.length; i += batchSize) {
      const slice = list.slice(i, i + batchSize);
      const batchRes = await Promise.all(
        slice.map(async (item) => {
          const info = await fetchCtbStopInfo(item.stop);
          return {
            seq: Number(item.seq),
            stopId: item.stop,
            nameTc: info ? info.nameTc : item.stop,
            nameEn: info ? info.nameEn : item.stop,
            lat: info ? info.lat : null,
            lng: info ? info.lng : null
          };
        })
      );
      results.push(...batchRes);
    }
    return results;
  }

  async function fetchCtbEta(stopId, route, dir = null) {
    const json = await fetchJson(`${CTB_BASE}/eta/CTB/${stopId}/${encodeURIComponent(route)}`);
    const list = (json && json.data) || [];
    const filtered = list
      .filter((item) => item.eta && (!dir || item.dir === dir))
      .sort((a, b) => new Date(a.eta) - new Date(b.eta));

    return filtered.slice(0, 3).map((item) => {
      const rmkTc = item.rmk_tc || '';
      const rmkEn = item.rmk_en || '';
      const isSched = /原定|scheduled/i.test(`${rmkTc} ${rmkEn}`);
      return {
        min: minutesFromIso(item.eta),
        clock: formatClockFromIso(item.eta),
        isGps: !isSched,
        remarkTc: rmkTc,
        remarkEn: rmkEn
      };
    });
  }

  // ---- 4. MTR ----
  async function fetchMtrEta(line, sta, dir = 'DOWN') {
    const json = await fetchJson(`${MTR_BASE}?line=${encodeURIComponent(line)}&sta=${encodeURIComponent(sta)}`);
    const key = `${line}-${sta}`;
    const block = json && json.data && json.data[key];
    if (!block) return [];
    const trains = Array.isArray(block[dir]) ? block[dir] : [];
    const nameMap = window.HK_DATA.MTR_STATION_NAME_MAP || {};
    return trains.slice(0, 3).map((tr) => {
      const destObj = nameMap[tr.dest];
      const timeStr = (tr.time || '').split(' ')[1]?.slice(0, 5) || '';
      return {
        min: Math.max(0, Number(tr.ttnt)),
        clock: timeStr,
        isGps: true,
        plat: tr.plat || '',
        destCode: tr.dest || '',
        remarkTc: destObj ? `${tr.plat}號月台 · 往${destObj.tc}` : `${tr.plat}號月台`,
        remarkEn: destObj ? `Plat ${tr.plat} · To ${destObj.en}` : `Plat ${tr.plat}`
      };
    });
  }

  // ---- 5. Unified Pin ETA Fetcher ----
  async function fetchPinEta(pin) {
    try {
      if (pin.operator === 'GMB') {
        return await fetchGmbRouteStopEta(pin.routeId, pin.routeSeq, pin.stopSeq);
      }
      if (pin.operator === 'KMB') {
        return await fetchKmbEta(pin.stopId, pin.route, pin.serviceType || '1', pin.bound || null);
      }
      if (pin.operator === 'CTB') {
        return await fetchCtbEta(pin.stopId, pin.route, pin.bound || null);
      }
      if (pin.operator === 'MTR') {
        return await fetchMtrEta(pin.line, pin.sta, pin.dir || 'DOWN');
      }
      return [];
    } catch {
      return [];
    }
  }

  // ---- 6. HKO Real-Time Weather ----
  async function fetchHkoWeather(lang = 'zh') {
    const hkoLang = lang === 'zh' ? 'tc' : 'en';
    const json = await fetchJson(`${HKO_BASE}?dataType=rhrread&lang=${hkoLang}`);
    const temps = (json && json.temperature && json.temperature.data) || [];
    // Prefer King's Park (right beside Parc Palais!) or Hong Kong Observatory
    const preferred =
      temps.find((t) => /京士柏|King's Park/i.test(t.place)) ||
      temps.find((t) => /香港天文台|Hong Kong Observatory/i.test(t.place)) ||
      temps[0] ||
      { place: lang === 'zh' ? '香港' : 'Hong Kong', value: '--' };

    const humidity = json && json.humidity && json.humidity.data && json.humidity.data[0]
      ? json.humidity.data[0].value
      : null;
    const iconCode = Array.isArray(json.icon) && json.icon.length ? json.icon[0] : 50;
    const uvObj = json && json.uvindex && Array.isArray(json.uvindex.data) && json.uvindex.data[0]
      ? json.uvindex.data[0]
      : null;
    const warnings = Array.isArray(json.warningMessage) ? json.warningMessage.filter(Boolean) : [];

    return {
      station: preferred.place,
      temp: preferred.value,
      humidity,
      iconCode,
      emoji: window.HK_DATA.getHkoEmoji(iconCode),
      uv: uvObj ? { value: uvObj.value, desc: uvObj.desc } : null,
      warnings
    };
  }

  // ---- 7. Unified Route Search (GMB + KMB + Citybus + MTR) ----
  async function searchAllRoutes(rawQuery) {
    const q = (rawQuery || '').trim().toUpperCase();
    if (!q) return [];

    // Instant MTR station / line match
    const mtrMatches = [];
    const mtrLines = window.HK_DATA.MTR_LINES;
    window.HK_DATA.MTR_STATIONS.forEach((st) => {
      const lineObj = mtrLines[st.line];
      const hay = `${st.line} ${st.sta} ${st.nameTc} ${st.nameEn} ${lineObj.nameTc} ${lineObj.nameEn} MTR 港鐵`.toUpperCase();
      if (hay.includes(q)) {
        mtrMatches.push({
          operator: 'MTR',
          route: st.line,
          line: st.line,
          sta: st.sta,
          color: lineObj.color,
          titleTc: `港鐵 ${st.nameTc}站 · ${lineObj.nameTc}`,
          titleEn: `MTR ${st.nameEn} Stn · ${lineObj.nameEn}`,
          subtitleTc: `${lineObj.upDestTc} / ${lineObj.downDestTc}`,
          subtitleEn: `${lineObj.upDestEn} / ${lineObj.downDestEn}`,
          lat: st.lat,
          lng: st.lng,
          score: st.sta === q || st.line === q ? 100 : 60
        });
      }
    });

    // Fetch official route catalogs in parallel (cached in IndexedDB after first load)
    const [gmbRes, kmbRes, ctbRes] = await Promise.allSettled([
      getGmbRouteCatalog(),
      getKmbRouteCatalog(),
      getCtbRouteCatalog()
    ]);

    const busMatches = [];

    if (gmbRes.status === 'fulfilled') {
      gmbRes.value.forEach((r) => {
        const ru = r.route.toUpperCase();
        if (ru === q || ru.startsWith(q)) {
          const is80m = ru === '80M' && r.region === 'KLN';
          busMatches.push({
            operator: 'GMB',
            region: r.region,
            route: r.route,
            titleTc: is80m ? '專線小巴 80M · 君頤峰 ↔ 佐敦站' : `專線小巴 ${r.route} (${r.region === 'KLN' ? '九龍' : r.region === 'HKI' ? '港島' : '新界'})`,
            titleEn: is80m ? 'GMB 80M · Parc Palais ↔ Jordan Stn' : `GMB ${r.route} (${r.region})`,
            subtitleTc: is80m ? '循環線 · 全部 7 站 · 點擊查看最近車站' : '點擊載入路線站點與最近車站實時到站',
            subtitleEn: is80m ? 'Circular · 7 stops · Tap for nearest stop' : 'Tap to load stops & nearest live ETA',
            score: is80m ? 150 : (ru === q ? (r.region === 'KLN' ? 115 : 95) : 70)
          });
        }
      });
    }

    if (kmbRes.status === 'fulfilled') {
      const seenKmb = new Set();
      kmbRes.value.forEach((r) => {
        const ru = r.route.toUpperCase();
        if ((ru === q || ru.startsWith(q)) && (r.serviceType === '1' || !seenKmb.has(ru))) {
          seenKmb.add(ru);
          const out = r.directions.O || r.directions.I;
          busMatches.push({
            operator: 'KMB',
            route: r.route,
            serviceType: r.serviceType,
            directions: r.directions,
            titleTc: `九巴 ${r.route} · ${out ? `${out.origTc} ↔ ${out.destTc}` : ''}`,
            titleEn: `KMB ${r.route} · ${out ? `${out.origEn} ↔ ${out.destEn}` : ''}`,
            subtitleTc: '點擊自動定位最近車站並查看實時到站',
            subtitleEn: 'Tap to auto-locate nearest stop & live ETA',
            score: ru === q ? 110 : 75
          });
        }
      });
    }

    if (ctbRes.status === 'fulfilled') {
      ctbRes.value.forEach((r) => {
        const ru = r.route.toUpperCase();
        if (ru === q || ru.startsWith(q)) {
          busMatches.push({
            operator: 'CTB',
            route: r.route,
            origTc: r.origTc,
            origEn: r.origEn,
            destTc: r.destTc,
            destEn: r.destEn,
            titleTc: `城巴 ${r.route} · ${r.origTc} ↔ ${r.destTc}`,
            titleEn: `Citybus ${r.route} · ${r.origEn} ↔ ${r.destEn}`,
            subtitleTc: '點擊自動定位最近車站並查看實時到站',
            subtitleEn: 'Tap to auto-locate nearest stop & live ETA',
            score: ru === q ? 108 : 72
          });
        }
      });
    }

    return [...busMatches, ...mtrMatches]
      .sort((a, b) => b.score - a.score || a.route.localeCompare(b.route))
      .slice(0, 24);
  }

  // ---- 8. Zero-API Destination Journey Finder (80M + MTR Combos, Direct Bus & Direct MTR) ----
  const COMBO_80M_MTR_PLANS = {
    tst: {
      mtrLine: 'TWL',
      mtrDir: 'DOWN',
      mtrRideMin: 2,
      transferMin: 3,
      mtrSummaryTc: '荃灣綫 (往中環) 1 個站直達 尖沙咀站 (車程約 2 分)',
      mtrSummaryEn: 'Tsuen Wan Line (to Central), 1 stop to Tsim Sha Tsui (~2 min)',
      dropoffTc: '港鐵 尖沙咀站',
      dropoffEn: 'MTR Tsim Sha Tsui Station'
    },
    central: {
      mtrLine: 'TWL',
      mtrDir: 'DOWN',
      mtrRideMin: 7,
      transferMin: 3,
      mtrSummaryTc: '荃灣綫 (往中環) 3 個站直達 中環站 (車程約 7 分)',
      mtrSummaryEn: 'Tsuen Wan Line (to Central), 3 stops to Central (~7 min)',
      dropoffTc: '港鐵 中環站',
      dropoffEn: 'MTR Central Station'
    },
    kowloon_tong: {
      mtrLine: 'TWL',
      mtrDir: 'UP',
      mtrRideMin: 12,
      transferMin: 4,
      mtrSummaryTc: '荃灣綫 (往荃灣) 至油麻地/太子，對面月台轉觀塘綫往 九龍塘站 (約 12 分)',
      mtrSummaryEn: 'Tsuen Wan Line (to Tsuen Wan) to YMT/Prince Edward, cross-platform to Kwun Tong Line → Kowloon Tong (~12 min)',
      dropoffTc: '港鐵 九龍塘站 (又一城)',
      dropoffEn: 'MTR Kowloon Tong (Festival Walk)'
    },
    whampoa: {
      mtrLine: 'TWL',
      mtrDir: 'UP',
      mtrRideMin: 9,
      transferMin: 4,
      mtrSummaryTc: '荃灣綫 1 站到油麻地，同層轉觀塘綫 (往黃埔) 2 站到 黃埔站 (約 9 分)',
      mtrSummaryEn: 'Tsuen Wan Line 1 stop to Yau Ma Tei, transfer Kwun Tong Line (to Whampoa) 2 stops (~9 min)',
      dropoffTc: '港鐵 黃埔站',
      dropoffEn: 'MTR Whampoa Station'
    },
    mong_kok: {
      mtrLine: 'TWL',
      mtrDir: 'UP',
      mtrRideMin: 4,
      transferMin: 3,
      mtrSummaryTc: '荃灣綫 (往荃灣) 2 個站直達 旺角站 (車程約 4 分)',
      mtrSummaryEn: 'Tsuen Wan Line (to Tsuen Wan), 2 stops to Mong Kok (~4 min)',
      dropoffTc: '港鐵 旺角站',
      dropoffEn: 'MTR Mong Kok Station'
    },
    causeway_bay: {
      mtrLine: 'TWL',
      mtrDir: 'DOWN',
      mtrRideMin: 11,
      transferMin: 4,
      mtrSummaryTc: '荃灣綫 2 站到金鐘，對面月台轉港島綫 2 站到 銅鑼灣站 (約 11 分)',
      mtrSummaryEn: 'Tsuen Wan Line 2 stops to Admiralty, cross-platform Island Line 2 stops to Causeway Bay (~11 min)',
      dropoffTc: '港鐵 銅鑼灣站',
      dropoffEn: 'MTR Causeway Bay Station'
    }
  };

  function estimateBusRideMinutes(boardStop, alightStop, fallbackDistM) {
    if (boardStop && alightStop && typeof boardStop.seq === 'number' && typeof alightStop.seq === 'number') {
      const stopDelta = Math.max(1, alightStop.seq - boardStop.seq);
      return Math.max(4, Math.min(45, Math.round(stopDelta * 2.2)));
    }
    if (fallbackDistM) {
      return Math.max(5, Math.min(40, Math.round((fallbackDistM / 1000) * 4.5)));
    }
    return 12;
  }

  async function findDirectRoutesToDestination(hubOrQuery, userCoords) {
    const hubs = window.HK_DATA.DESTINATION_HUBS || [];
    let hub = null;

    if (typeof hubOrQuery === 'object' && hubOrQuery !== null) {
      hub = hubOrQuery;
    } else {
      const q = String(hubOrQuery || '').trim().toUpperCase();
      if (!q) return { hub: null, options: [] };
      hub = hubs.find((h) =>
        h.id.toUpperCase() === q ||
        h.nameTc.toUpperCase().includes(q) ||
        h.nameEn.toUpperCase().includes(q) ||
        h.keywords.some((kw) => kw.toUpperCase().includes(q) || q.includes(kw.toUpperCase()))
      );
      if (!hub) {
        // Synthesize a dynamic keyword hub for arbitrary HK place names (e.g. 觀塘, 沙田, 太子)
        const matchedMtr = window.HK_DATA.MTR_STATIONS.find((s) =>
          s.nameTc.toUpperCase().includes(q) || s.nameEn.toUpperCase().includes(q)
        );
        hub = {
          id: `custom-${q}`,
          nameTc: String(hubOrQuery).trim(),
          nameEn: String(hubOrQuery).trim(),
          lat: matchedMtr ? matchedMtr.lat : null,
          lng: matchedMtr ? matchedMtr.lng : null,
          radiusM: 900,
          keywords: [q],
          kmbCandidates: [],
          ctbCandidates: [],
          mtrTargets: matchedMtr
            ? [{ line: matchedMtr.line, targetSta: matchedMtr.sta, seqOrder: null, towardTargetDir: 'AUTO' }]
            : []
        };
      }
    }

    const options = [];
    const MAX_WALK_M = 1200;

    // 0) GMB 80M -> Jordan Stn + MTR Combo option (whenever user is near Parc Palais / QEH stops 1-3!)
    const comboPlan = COMBO_80M_MTR_PLANS[hub.id];
    const gmb80mOutboundStops = window.HK_DATA.GMB_80M.stops.slice(0, 3);
    let nearest80mOut = null;
    let nearest80mDist = Infinity;
    gmb80mOutboundStops.forEach((st) => {
      const d = distanceMeters(userCoords.lat, userCoords.lng, st.lat, st.lng);
      if (d != null && d < nearest80mDist) {
        nearest80mDist = d;
        nearest80mOut = st;
      }
    });

    const comboTask = (async () => {
      if (!comboPlan || !nearest80mOut || nearest80mDist > 550) return null;
      const [eta80m, etaMtr] = await Promise.all([
        fetchGmbRouteStopEta(2001557, 1, nearest80mOut.stopSeq).catch(() => []),
        fetchMtrEta(comboPlan.mtrLine, 'JOR', comboPlan.mtrDir).catch(() => [])
      ]);
      const gmbRideMin = nearest80mOut.stopSeq === 1 ? 6 : nearest80mOut.stopSeq === 2 ? 5 : 3;
      const walkM = Math.max(1, Math.round(nearest80mDist / 75));
      const catch80m = eta80m.find((e) => e.min >= walkM) || eta80m[0];
      const waitAndWalkMin = catch80m ? Math.max(walkM, catch80m.min) : walkM + 8;
      const totalEstMin = waitAndWalkMin + gmbRideMin + comboPlan.transferMin + comboPlan.mtrRideMin;

      return {
        id: `combo-80m-${nearest80mOut.stopSeq}-${hub.id}`,
        kind: 'combo',
        operator: 'GMB',
        route: '80M+MTR',
        stopNameTc: nearest80mOut.nameTc,
        stopNameEn: nearest80mOut.nameEn,
        destTc: `80M 往佐敦站 → 轉港鐵往 ${hub.nameTc}`,
        destEn: `80M to Jordan Stn → MTR to ${hub.nameEn}`,
        dropoffTc: comboPlan.dropoffTc,
        dropoffEn: comboPlan.dropoffEn,
        mtrSummaryTc: comboPlan.mtrSummaryTc,
        mtrSummaryEn: comboPlan.mtrSummaryEn,
        mtrNextEtas: etaMtr,
        gmbRideMin,
        rideMin: gmbRideMin + comboPlan.transferMin + comboPlan.mtrRideMin,
        totalEstMin,
        lat: nearest80mOut.lat,
        lng: nearest80mOut.lng,
        walkDist: nearest80mDist,
        etas: eta80m,
        canPin: false
      };
    })();

    // 1) Direct MTR options from nearest station on matching lines
    const mtrTasks = (hub.mtrTargets || []).map(async (mt) => {
      const lineObj = window.HK_DATA.MTR_LINES[mt.line];
      if (!lineObj) return null;
      const lineStations = window.HK_DATA.MTR_STATIONS.filter((s) => s.line === mt.line && s.sta !== mt.targetSta);
      if (!lineStations.length) return null;

      let bestSt = null;
      let bestDist = Infinity;
      lineStations.forEach((s) => {
        const d = distanceMeters(userCoords.lat, userCoords.lng, s.lat, s.lng);
        if (d != null && d < bestDist) {
          bestDist = d;
          bestSt = s;
        }
      });

      if (!bestSt || bestDist > MAX_WALK_M) return null;

      // Determine exact UP vs DOWN direction along seqOrder
      let dir = mt.towardTargetDir;
      if (dir === 'AUTO') {
        const seq = mt.seqOrder || window.HK_DATA.MTR_STATIONS.filter((s) => s.line === mt.line).map((s) => s.sta);
        const idxUser = seq.indexOf(bestSt.sta);
        const idxTarget = seq.indexOf(mt.targetSta);
        if (idxUser >= 0 && idxTarget >= 0) {
          dir = idxTarget > idxUser ? 'UP' : 'DOWN';
        } else {
          dir = 'DOWN';
        }
      }

      const etas = await fetchMtrEta(mt.line, bestSt.sta, dir).catch(() => []);
      const destLabelTc = dir === 'UP' ? lineObj.upDestTc : lineObj.downDestTc;
      const destLabelEn = dir === 'UP' ? lineObj.upDestEn : lineObj.downDestEn;
      const targetName = window.HK_DATA.MTR_STATION_NAME_MAP[mt.targetSta] || { tc: hub.nameTc, en: hub.nameEn };
      const seqList = mt.seqOrder || window.HK_DATA.MTR_STATIONS.filter((s) => s.line === mt.line).map((s) => s.sta);
      const stopsBetween = Math.max(1, Math.abs(seqList.indexOf(mt.targetSta) - seqList.indexOf(bestSt.sta)));
      const rideMin = Math.max(2, stopsBetween * 2 + 1);
      const walkM = Math.max(1, Math.round(bestDist / 75));
      const catchEta = etas.find((e) => e.min >= walkM);
      const boardTime = catchEta ? catchEta.min : walkM + 3;

      return {
        id: `mtr-${mt.line}-${bestSt.sta}-${dir}`,
        kind: 'mtr',
        operator: 'MTR',
        route: mt.line,
        line: mt.line,
        sta: bestSt.sta,
        dir,
        color: lineObj.color,
        stopNameTc: `港鐵 ${bestSt.nameTc}站`,
        stopNameEn: `MTR ${bestSt.nameEn} Station`,
        destTc: `${lineObj.nameTc} · ${destLabelTc}`,
        destEn: `${lineObj.nameEn} · ${destLabelEn}`,
        dropoffTc: `港鐵 ${targetName.tc}站 (${stopsBetween}個站)`,
        dropoffEn: `MTR ${targetName.en} Station (${stopsBetween} stop${stopsBetween > 1 ? 's' : ''})`,
        rideMin,
        totalEstMin: boardTime + rideMin,
        lat: bestSt.lat,
        lng: bestSt.lng,
        walkDist: bestDist,
        etas,
        canPin: true
      };
    });

    // 2) Direct KMB bus options (curated corridor routes + catalog terminus matches)
    const kmbCatalog = await getKmbRouteCatalog().catch(() => []);
    const kmbRouteSet = new Set(hub.kmbCandidates || []);

    // Also include up to 4 dynamic KMB catalog routes whose destination matches hub keywords
    let dynamicAdded = 0;
    for (const r of kmbCatalog) {
      if (r.serviceType !== '1' || kmbRouteSet.has(r.route)) continue;
      const texts = Object.values(r.directions || {})
        .map((d) => `${d.destTc} ${d.destEn}`.toUpperCase())
        .join(' ');
      if (hub.keywords.some((kw) => texts.includes(kw.toUpperCase()))) {
        kmbRouteSet.add(r.route);
        dynamicAdded += 1;
        if (dynamicAdded >= 4) break;
      }
    }

    const kmbRouteObjs = Array.from(kmbRouteSet)
      .map((code) => kmbCatalog.find((r) => r.route === code && r.serviceType === '1') || kmbCatalog.find((r) => r.route === code))
      .filter(Boolean)
      .slice(0, 12);

    const kmbTasks = kmbRouteObjs.map(async (rObj) => {
      const dirs = Object.values(rObj.directions || {});
      for (const dirInfo of dirs) {
        try {
          const stops = await fetchKmbRouteStopsWithCoords(rObj.route, dirInfo.dirParam, rObj.serviceType || '1');
          if (!stops.length) continue;

          // Find closest boarding stop to user
          let boardStop = null;
          let boardDist = Infinity;
          stops.forEach((st) => {
            const d = distanceMeters(userCoords.lat, userCoords.lng, st.lat, st.lng);
            if (d != null && d < boardDist) {
              boardDist = d;
              boardStop = st;
            }
          });

          if (!boardStop || boardDist > MAX_WALK_M) continue;

          // Verify directionality: a LATER stop (seq > boardStop.seq) must reach the destination hub!
          let alightStop = null;
          let bestAlightDist = Infinity;
          const destTextMatches = hub.keywords.some((kw) =>
            `${dirInfo.destTc} ${dirInfo.destEn}`.toUpperCase().includes(kw.toUpperCase())
          );

          stops.forEach((st) => {
            if (st.seq <= boardStop.seq) return;
            if (hub.lat != null && hub.lng != null) {
              const dDest = distanceMeters(hub.lat, hub.lng, st.lat, st.lng);
              if (dDest != null && dDest <= (hub.radiusM || 850) && dDest < bestAlightDist) {
                bestAlightDist = dDest;
                alightStop = st;
              }
            } else {
              const stName = `${st.nameTc} ${st.nameEn}`.toUpperCase();
              if (hub.keywords.some((kw) => stName.includes(kw.toUpperCase())) && !alightStop) {
                alightStop = st;
              }
            }
          });

          // Strict geometric check when hub has GPS coords — eliminates false matches like "Sau Mau Ping (Central)"!
          if (hub.lat != null && hub.lng != null) {
            if (!alightStop) continue;
          } else if (!alightStop && !destTextMatches) {
            continue;
          }
          // Avoid suggesting boarding right at the final stop
          if (boardStop.seq >= stops[stops.length - 1].seq) continue;

          const etas = await fetchKmbEta(boardStop.stopId, rObj.route, rObj.serviceType || '1', dirInfo.bound).catch(() => []);
          const rideMin = estimateBusRideMinutes(boardStop, alightStop, hub.lat != null ? distanceMeters(boardStop.lat, boardStop.lng, hub.lat, hub.lng) : null);
          const walkM = Math.max(1, Math.round(boardDist / 75));
          const catchEta = etas.find((e) => e.min >= walkM);
          const boardTime = catchEta ? catchEta.min : (etas.length > 0 ? walkM + 15 : walkM + 30);

          return {
            id: `kmb-${rObj.route}-${dirInfo.bound}-${boardStop.stopId}`,
            kind: 'bus',
            operator: 'KMB',
            route: rObj.route,
            serviceType: rObj.serviceType || '1',
            bound: dirInfo.bound,
            stopId: boardStop.stopId,
            stopNameTc: boardStop.nameTc,
            stopNameEn: boardStop.nameEn,
            destTc: `往 ${dirInfo.destTc}`,
            destEn: `To ${dirInfo.destEn}`,
            dropoffTc: alightStop ? alightStop.nameTc : dirInfo.destTc,
            dropoffEn: alightStop ? alightStop.nameEn : dirInfo.destEn,
            rideMin,
            totalEstMin: boardTime + rideMin,
            lat: boardStop.lat,
            lng: boardStop.lng,
            walkDist: boardDist,
            etas,
            canPin: true
          };
        } catch {
          // continue checking other direction
        }
      }
      return null;
    });

    // 3) Direct Citybus candidates (max 2 non-KMB routes to stay fast and avoid CTB rate limits)
    const ctbFilteredCodes = (hub.ctbCandidates || []).filter((code) => !kmbRouteSet.has(code)).slice(0, 2);
    const ctbCatalog = ctbFilteredCodes.length > 0
      ? await getCtbRouteCatalog().catch(() => [])
      : [];
    const ctbTasks = ctbFilteredCodes.map(async (code) => {
      const rInfo = ctbCatalog.find((r) => r.route === code);
      if (!rInfo) return null;

      for (const bound of ['O', 'I']) {
        const dirParam = bound === 'O' ? 'outbound' : 'inbound';
        const destTc = bound === 'O' ? rInfo.destTc : rInfo.origTc;
        const destEn = bound === 'O' ? rInfo.destEn : rInfo.origEn;
        try {
          const stops = await fetchCtbRouteStopsWithCoords(code, dirParam);
          if (!stops.length) continue;

          let boardStop = null;
          let boardDist = Infinity;
          stops.forEach((st) => {
            const d = distanceMeters(userCoords.lat, userCoords.lng, st.lat, st.lng);
            if (d != null && d < boardDist) {
              boardDist = d;
              boardStop = st;
            }
          });
          if (!boardStop || boardDist > MAX_WALK_M) continue;

          let alightStop = null;
          let bestAlightDist = Infinity;
          const destMatches = hub.keywords.some((kw) => `${destTc} ${destEn}`.toUpperCase().includes(kw.toUpperCase()));
          stops.forEach((st) => {
            if (st.seq <= boardStop.seq) return;
            if (hub.lat != null && hub.lng != null) {
              const dDest = distanceMeters(hub.lat, hub.lng, st.lat, st.lng);
              if (dDest != null && dDest <= (hub.radiusM || 950) && dDest < bestAlightDist) {
                bestAlightDist = dDest;
                alightStop = st;
              }
            }
          });
          if (hub.lat != null && hub.lng != null) {
            if (!alightStop) continue;
          } else if (!alightStop && !destMatches) {
            continue;
          }
          if (boardStop.seq >= stops[stops.length - 1].seq) continue;

          const etas = await fetchCtbEta(boardStop.stopId, code, bound).catch(() => []);
          const rideMin = estimateBusRideMinutes(boardStop, alightStop, hub.lat != null ? distanceMeters(boardStop.lat, boardStop.lng, hub.lat, hub.lng) : null);
          const walkM = Math.max(1, Math.round(boardDist / 75));
          const catchEta = etas.find((e) => e.min >= walkM);
          const boardTime = catchEta ? catchEta.min : (etas.length > 0 ? walkM + 15 : walkM + 30);

          return {
            id: `ctb-${code}-${bound}-${boardStop.stopId}`,
            kind: 'bus',
            operator: 'CTB',
            route: code,
            bound,
            stopId: boardStop.stopId,
            stopNameTc: boardStop.nameTc,
            stopNameEn: boardStop.nameEn,
            destTc: `往 ${destTc}`,
            destEn: `To ${destEn}`,
            dropoffTc: alightStop ? alightStop.nameTc : destTc,
            dropoffEn: alightStop ? alightStop.nameEn : destEn,
            rideMin,
            totalEstMin: boardTime + rideMin,
            lat: boardStop.lat,
            lng: boardStop.lng,
            walkDist: boardDist,
            etas,
            canPin: true
          };
        } catch {
          // ignore direction failure
        }
      }
      return null;
    });

    const settled = await Promise.all([comboTask, ...mtrTasks, ...kmbTasks, ...ctbTasks]);
    settled.forEach((item) => {
      if (item) options.push(item);
    });

    // Rank by total estimated door-to-door journey time (walk + wait + ride + transfer)
    options.sort((a, b) => (a.totalEstMin || 99) - (b.totalEstMin || 99));

    return { hub, options };
  }

  return {
    distanceMeters,
    fetchGmbRouteStopEta,
    fetchGmb80mAllStopsEta,
    fetchGmbRouteDetails,
    fetchGmbRouteStopsWithCoords,
    fetchKmbRouteStopsWithCoords,
    fetchKmbEta,
    fetchCtbRouteStopsWithCoords,
    fetchCtbEta,
    fetchMtrEta,
    fetchPinEta,
    fetchHkoWeather,
    searchAllRoutes,
    findDirectRoutesToDestination
  };
})();
