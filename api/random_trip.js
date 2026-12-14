/* =========================================================
   GET /api/random_trip   (Vercel 서버리스 함수)
   도시·달·일수를 랜덤으로 골라 여행 일정을 JSON 으로 돌려줍니다.
   ?city=osaka&month=4&days=3 처럼 일부만 고정할 수 있어요.
   데이터와 일정 생성기는 사이트가 쓰는 js/ 파일을 그대로 읽습니다.
   ========================================================= */
const fs = require('fs');
const path = require('path');

const SITE = 'https://gdmentlaw-dev.github.io/travel-info/';
const DAYS = [2, 3, 4, 5];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

// js/ 파일은 브라우저용 전역 스크립트라 한 덩어리로 이어 붙여 실행합니다.
function loadSiteData() {
  const root = path.join(process.cwd(), 'js');
  const cities = fs.readdirSync(path.join(root, 'cities')).filter(f => f.endsWith('.js')).sort();
  const files = ['data.js', 'credits.js', ...cities.map(f => `cities/${f}`), 'planner.js'];
  const code = files.map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n;\n');
  return new Function(`${code}\nreturn { DESTINATIONS, Planner, imgUrl, imgCredit, creditLabel, wearFor };`)();
}

let cache = null;
const pick = list => list[Math.floor(Math.random() * list.length)];

// 값이 없으면 undefined(→ 랜덤), 허용 범위를 벗어나면 null(→ 400)
function numberParam(value, allowed) {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return allowed.includes(n) ? n : null;
}

function findDest(all, value) {
  const key = String(value).trim().toLowerCase();
  return Object.values(all).find(d => d.id === key || d.aliases.some(a => a.toLowerCase() === key));
}

function buildTrip(site, dest, month, days) {
  const { Planner, imgUrl, imgCredit, creditLabel, wearFor } = site;
  const photo = img => img ? { url: imgUrl(img, 960), credit: creditLabel(img), source: imgCredit(img) } : null;
  const c = dest.climate[month];

  const item = it => {
    if (it.type === 'move') return { type: 'move', minutes: it.min, km: Math.round(it.km * 10) / 10, by: it.mode };
    if (it.type === 'base') return { type: it.kind, time: it.time, name: it.name, label: it.label, lat: it.lat, lng: it.lng };
    if (it.type !== 'spot') return { type: it.type, time: it.time, name: it.name, text: it.text, minutes: it.dur };
    const s = it.spot;
    return {
      type: 'spot', time: it.time, endTime: it.endTime, minutes: it.dur,
      name: s.name, localName: s.local, category: s.cat, description: s.desc,
      tip: (s.monthNote && s.monthNote[month]) || s.tip || null,
      tags: s.tags, lat: s.lat, lng: s.lng, photo: photo(s.img),
    };
  };

  return {
    city: { id: dest.id, name: dest.name, nameEn: dest.nameEn, tagline: dest.tagline, photo: photo(dest.hero) },
    month,
    days,
    title: `${month}월의 ${dest.name} ${days - 1}박 ${days}일`,
    climate: {
      avgTemp: c.t, highTemp: c.hi, rainMm: c.rain, seaTemp: c.sea ?? null,
      wear: c.wear || wearFor(c.t), note: c.note,
    },
    itinerary: Planner.build(dest, month, days).map(d => ({
      day: d.day, title: d.title, subtitle: d.subtitle, totalKm: d.totalKm, endTime: d.endTime,
      schedule: d.items.map(item),
    })),
    link: `${SITE}?city=${dest.id}&month=${month}&days=${days}`,
  };
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');   // 다른 사이트(GitHub Pages)에서 호출 허용
  res.setHeader('Cache-Control', 'no-store');          // 호출할 때마다 새로 뽑기
  res.end(JSON.stringify(body, null, 2));
}

module.exports = (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return send(res, 405, { error: 'GET 요청만 지원합니다.' });
  }
  cache = cache || loadSiteData();
  const all = cache.DESTINATIONS;
  const q = Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);

  const month = numberParam(q.month, MONTHS);
  const days = numberParam(q.days, DAYS);
  const dest = q.city ? findDest(all, q.city) : pick(Object.values(all));

  if (!dest) return send(res, 400, { error: '지원하지 않는 도시입니다.', cities: Object.keys(all) });
  if (month === null) return send(res, 400, { error: 'month 는 1~12 여야 합니다.' });
  if (days === null) return send(res, 400, { error: 'days 는 2~5 여야 합니다.' });

  send(res, 200, buildTrip(cache, dest, month ?? pick(MONTHS), days ?? pick(DAYS)));
};
