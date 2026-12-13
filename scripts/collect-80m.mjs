/**
 * GMB 80M (Parc Palais <-> Jordan Stn) Automated Fleet Pattern Collector
 * Polls data.etagmb.gov.hk for all 7 stops, detects 1-bus vs 2-bus operation
 * and average headway gap, and updates data/80m-pattern.json.
 * Zero external dependencies — runs on Node 18+ (built-in fetch).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, '..', 'data', '80m-pattern.json');

const ROUTE_ID = 2001557;
const ROUTE_SEQ = 1;
const STOP_COUNT = 7;

function getHktNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23'
  }).formatToParts(now);

  const map = {};
  parts.forEach((p) => {
    map[p.type] = p.value;
  });

  const hour = Number(map.hour);
  const isWeekend = map.weekday === 'Sat' || map.weekday === 'Sun';
  return {
    iso: now.toISOString(),
    hktLabel: `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute} HKT`,
    hour,
    dayType: isWeekend ? 'weekend' : 'weekday'
  };
}

function isScheduled(item) {
  const en = (item.remarks_en || '').toLowerCase();
  const tc = item.remarks_tc || '';
  return en.includes('scheduled') || tc.includes('未開出') || tc.includes('原定');
}

async function fetchStopEta(seq) {
  const url = `https://data.etagmb.gov.hk/eta/route-stop/${ROUTE_ID}/${ROUTE_SEQ}/${seq}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Stop ${seq} HTTP ${res.status}`);
  const json = await res.json();
  const list = (json && json.data && Array.isArray(json.data.eta)) ? json.data.eta : [];
  return list.slice(0, 3).map((item) => ({
    min: typeof item.diff === 'number' ? Math.max(0, item.diff) : null,
    isGps: !isScheduled(item)
  }));
}

function analyzeLoop(etasBySeq) {
  let waveBuses = 0;
  let maxGpsAtSingleStop = 0;
  let prevFirstGpsMin = null;
  const gaps = [];

  for (let seq = 1; seq <= STOP_COUNT; seq++) {
    const list = etasBySeq[seq] || [];
    const gpsList = list.filter((e) => e.isGps && typeof e.min === 'number');

    if (gpsList.length > maxGpsAtSingleStop) {
      maxGpsAtSingleStop = gpsList.length;
    }

    if (gpsList.length > 0) {
      const firstMin = gpsList[0].min;
      const isNewWave = prevFirstGpsMin === null || firstMin < prevFirstGpsMin;
      if (isNewWave && firstMin <= 15) {
        waveBuses += 1;
      }
      prevFirstGpsMin = firstMin;
    } else {
      prevFirstGpsMin = null;
    }

    if (list.length >= 2 && typeof list[0].min === 'number' && typeof list[1].min === 'number') {
      const g = list[1].min - list[0].min;
      if (g >= 4 && g <= 25) gaps.push(g);
    }
  }

  const detectedCount = Math.max(waveBuses, maxGpsAtSingleStop);
  const avgGap = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;

  let isTwoBus = null;
  if (detectedCount >= 2) {
    isTwoBus = true;
  } else if (detectedCount === 1) {
    isTwoBus = avgGap !== null && avgGap <= 11;
  } else if (avgGap !== null) {
    isTwoBus = avgGap <= 12;
  }

  return { detectedCount, avgGap, isTwoBus };
}

function loadPatternFile() {
  if (!fs.existsSync(DATA_PATH)) {
    return {
      route: 'KLN-80M',
      routeId: ROUTE_ID,
      updatedAt: null,
      totalSamples: 0,
      weekday: {},
      weekend: {},
      recentLogs: []
    };
  }
  return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
}

async function main() {
  const force = process.argv.includes('--force');
  const hkt = getHktNow();

  if (!force && (hkt.hour < 7 || hkt.hour > 21)) {
    console.log(`Outside 80M operating hours (${hkt.hktLabel}); skipping.`);
    return;
  }

  const results = await Promise.allSettled(
    Array.from({ length: STOP_COUNT }, (_, i) => fetchStopEta(i + 1))
  );

  const etasBySeq = {};
  let okCount = 0;
  results.forEach((r, idx) => {
    if (r.status === 'fulfilled') {
      etasBySeq[idx + 1] = r.value;
      okCount += 1;
    } else {
      etasBySeq[idx + 1] = [];
    }
  });

  if (okCount === 0) {
    console.error('All stop fetches failed; not modifying pattern file.');
    process.exitCode = 1;
    return;
  }

  const analysis = analyzeLoop(etasBySeq);
  if (analysis.isTwoBus === null) {
    console.log(`No usable ETA or headway signal at ${hkt.hktLabel}; skipping.`);
    return;
  }

  const data = loadPatternFile();
  const hourKey = String(hkt.hour);
  const bucket = data[hkt.dayType][hourKey] || {
    samples: 0,
    twoCount: 0,
    oneCount: 0,
    gapSum: 0,
    gapCount: 0
  };

  bucket.samples += 1;
  if (analysis.isTwoBus) bucket.twoCount += 1;
  else bucket.oneCount += 1;
  if (analysis.avgGap !== null) {
    bucket.gapSum += analysis.avgGap;
    bucket.gapCount += 1;
  }

  data[hkt.dayType][hourKey] = bucket;
  data.totalSamples = (data.totalSamples || 0) + 1;
  data.updatedAt = hkt.iso;
  data.recentLogs = [
    {
      time: hkt.hktLabel,
      dayType: hkt.dayType,
      hour: hkt.hour,
      detectedGpsVans: analysis.detectedCount,
      avgGapMin: analysis.avgGap,
      mode: analysis.isTwoBus ? '2-bus' : '1-bus'
    },
    ...(Array.isArray(data.recentLogs) ? data.recentLogs : [])
  ].slice(0, 30);

  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

  console.log(
    `Logged ${hkt.hktLabel} (${hkt.dayType}): mode=${analysis.isTwoBus ? '2-bus' : '1-bus'}, ` +
    `liveVans=${analysis.detectedCount}, avgGap=${analysis.avgGap ?? 'n/a'}m (totalSamples=${data.totalSamples})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
