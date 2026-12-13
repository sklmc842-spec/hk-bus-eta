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

  // ---- 8. Zero-API Destination Direct Route Finder (Whampoa, TST, Central, Kowloon Tong & more) ----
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
    const MAX_WALK_M = 1500;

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

      return {
        id: `mtr-${mt.line}-${bestSt.sta}-${dir}`,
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
        dropoffTc: `港鐵 ${targetName.tc}站`,
        dropoffEn: `MTR ${targetName.en} Station`,
        lat: bestSt.lat,
        lng: bestSt.lng,
        walkDist: bestDist,
        etas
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

          if (!alightStop && !destTextMatches) continue;
          // Avoid suggesting boarding right at the final stop
          if (boardStop.seq >= stops[stops.length - 1].seq) continue;

          const etas = await fetchKmbEta(boardStop.stopId, rObj.route, rObj.serviceType || '1', dirInfo.bound).catch(() => []);
          return {
            id: `kmb-${rObj.route}-${dirInfo.bound}-${boardStop.stopId}`,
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
            lat: boardStop.lat,
            lng: boardStop.lng,
            walkDist: boardDist,
            etas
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
          if (!alightStop && !destMatches) continue;
          if (boardStop.seq >= stops[stops.length - 1].seq) continue;

          const etas = await fetchCtbEta(boardStop.stopId, code, bound).catch(() => []);
          return {
            id: `ctb-${code}-${bound}-${boardStop.stopId}`,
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
            lat: boardStop.lat,
            lng: boardStop.lng,
            walkDist: boardDist,
            etas
          };
        } catch {
          // ignore direction failure
        }
      }
      return null;
    });

    const settled = await Promise.all([...mtrTasks, ...kmbTasks, ...ctbTasks]);
    settled.forEach((item) => {
      if (item) options.push(item);
    });

    // Rank by realistic time-to-board: never let an un-catchable 1-min train beat a nearby bus!
    options.sort((a, b) => {
      const walkA = Math.max(1, Math.round(a.walkDist / 75));
      const walkB = Math.max(1, Math.round(b.walkDist / 75));
      const catchA = a.etas.find((e) => e.min >= walkA);
      const catchB = b.etas.find((e) => e.min >= walkB);
      const boardA = catchA
        ? catchA.min
        : a.etas.length > 0
        ? a.operator === 'MTR'
          ? walkA + 3
          : walkA + 18
        : walkA + 45;
      const boardB = catchB
        ? catchB.min
        : b.etas.length > 0
        ? b.operator === 'MTR'
          ? walkB + 3
          : walkB + 18
        : walkB + 45;
      return (boardA + walkA * 0.25) - (boardB + walkB * 0.25);
    });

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
