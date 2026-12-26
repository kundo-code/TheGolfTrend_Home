#!/usr/bin/env node
/* THE GOLF TREND — 검색엔진·AI 검색용 상품 정적 페이지 생성기
 *
 * 왜 필요한가: 홈페이지의 상품은 관리자가 입력해 Supabase(kundo_site_state)에 저장되고, 방문자 브라우저에서 JS가 읽어 화면을 그린다.
 *   그런데 AI 검색 크롤러(ChatGPT·Perplexity·Claude 등)와 일부 검색엔진은 JS를 실행하지 않아, 처음 받는 HTML에 상품이 하나도 없다.
 *   이 스크립트는 상품마다 "처음부터 내용이 들어 있는" 정적 HTML 페이지를 만들어 저장소(GitHub Pages)에 올린다.
 *
 * 어떻게 만드는가(데이터가 홈페이지와 어긋나지 않도록): 홈페이지(index.html)를 헤드리스 브라우저로 열고, 홈페이지가 쓰는 함수
 *   (getProducts·isProductVisible 등)로 "지금 홈페이지에 보이는 상품"을 그대로 뽑는다. 상품 데이터는 Supabase에서 받아 주입한다.
 *   → 관리자 입력값·기본 상품·노출 기간(만료 상품 숨김) 규칙이 홈페이지와 항상 같다.
 *
 * 만드는 것:  golf/index.html(전체) · golf/overseas/ · golf/domestic/ · golf/<국가·권역>/ · golf/<국가·권역>/<상품코드>/ · sitemap.xml · llms.txt
 * 원칙:  등록된 값만 쓴다. 비어 있는 항목은 줄 자체를 만들지 않는다(숫자·가격·시기를 만들어 내지 않음).
 *        구조화 데이터(JSON-LD)는 같은 페이지에 보이는 내용과 1:1로 맞춘다.
 *
 * 실행:  node scripts/build-seo-pages.js          (Playwright 필요: scripts/package.json)
 *        환경변수  SEO_SITE_STATE_FILE=파일경로  → Supabase 대신 저장해 둔 site state JSON 사용(테스트용)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://thegolftrend.co.kr';
const OUT = path.join(ROOT, 'golf');
const SOURCE_HTML = 'index.html';

// ── 도우미 ──────────────────────────────────────────────────
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const won = n => Number(n).toLocaleString('ko-KR') + '원';
// 화폐 단위 — 관리자에서 금액 옆에 고른 단위(없으면 원화). 환율 환산 없이 등록된 금액에 단위만 붙인다
const CUR_SYM = { KRW: '원', USD: '$', SGD: 'S$', THB: '฿', VND: '₫', PHP: '₱', MYR: 'RM', IDR: 'Rp', KHR: '៛', LAK: '₭', MMK: 'K', BND: 'B$', JPY: '¥', EUR: '€', CNY: '¥' };
const curOf = c => (CUR_SYM[c] ? c : 'KRW');
const money = (n, c) => Number(n).toLocaleString('ko-KR') + CUR_SYM[curOf(c)];
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const kstDate = iso => { const d = new Date(new Date(iso).getTime() + 9 * 3600000); return d.toISOString().slice(0, 10); };
const codeOf = uid => String(uid || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const urlProduct = (cat, code) => `/golf/${cat}/${code}/`;
const abs = u => /^https?:\/\//.test(u) ? u : ORIGIN + (u.startsWith('/') ? u : '/' + u);

function readConst(name) {
  const m = new RegExp(`const ${name}\\s*=\\s*'([^']+)'`).exec(fs.readFileSync(path.join(ROOT, SOURCE_HTML), 'utf8'));
  if (!m) throw new Error(`${name}을 ${SOURCE_HTML}에서 찾지 못했습니다`);
  return m[1];
}

async function loadSiteState() {
  if (process.env.SEO_SITE_STATE_FILE) {
    const j = JSON.parse(fs.readFileSync(process.env.SEO_SITE_STATE_FILE, 'utf8'));
    return Array.isArray(j) ? j[0] : j;
  }
  const url = readConst('SUPABASE_URL'), key = readConst('SUPABASE_ANON_KEY');
  const res = await fetch(`${url}/rest/v1/kundo_site_state?id=eq.1&select=updated_at,data`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Supabase 응답 오류 ${res.status}`);
  const rows = await res.json();
  if (!rows.length || !rows[0].data) throw new Error('kundo_site_state에 데이터가 없습니다');
  // TGT_Management에서 홈페이지로 보낸 값(가격 등). 홈페이지 코드가 상품 위에 겹치므로 여기서는 받아서 넘겨주기만 한다.
  // 테이블이 아직 없으면(연결 전) 빈 목록이고, 그 밖의 실패는 예전 가격으로 페이지를 만들지 않도록 멈춘다.
  const pub = await fetch(`${url}/rest/v1/tgt_site_publish?select=site_uid,payload`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (pub.ok) rows[0].publish = await pub.json(); else if (pub.status === 404) rows[0].publish = []; else throw new Error('tgt_site_publish 읽기 실패: ' + pub.status);
  return rows[0];
}

// ── 1) 홈페이지에서 "지금 보이는 상품" 뽑기 ───────────────────────
async function extract(state) {
  const { chromium } = require('playwright');
  const server = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200); r.end(d); } });
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());   // 외부 요청 차단(글꼴·CDN 등) — 데이터는 아래에서 주입
    await ctx.addInitScript(({ data, updated, publish }) => {
      const mk = table => { const q = { select() { return q; }, order() { return q; }, limit() { return q; }, eq() { return q; }, gt() { return q; }, gte() { return q; }, in() { return q; }, range() { return q; },
        upsert() { return Promise.resolve({ error: null }); }, insert() { return Promise.resolve({ error: null }); },
        maybeSingle() { return Promise.resolve(table === 'kundo_site_state' ? { data: { data, updated_at: updated }, error: null } : { data: null, error: null }); },
        then(res) { return Promise.resolve(table === 'kundo_site_state' ? { data: [{ data }], error: null } : { data: table === 'tgt_site_publish' ? publish : [], error: null }).then(res); } }; return q; };
      window.supabase = { createClient: () => ({ from: mk, rpc: () => Promise.resolve({ data: null, error: null }),
        auth: { getSession: () => Promise.resolve({ data: { session: null } }), onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; } },
        storage: { from: () => ({}) }, channel: () => ({ on() { return this; }, subscribe() { return this; } }) }) };
    }, { data: state.data, updated: state.updated_at, publish: state.publish || [] });
    const page = await ctx.newPage();
    page.on('pageerror', e => console.warn('[홈페이지 오류]', e.message));
    await page.goto(`http://127.0.0.1:${port}/${SOURCE_HTML}`, { waitUntil: 'load' });
    const pulled = await page.evaluate(() => siteStatePulled);
    if (!pulled) throw new Error('홈페이지가 상품 데이터를 불러오지 못했습니다');
    return await page.evaluate(extractInPage);
  } finally { await browser.close(); server.close(); }
}

// 브라우저 안에서 실행 — 홈페이지의 전역 함수·상수를 그대로 쓴다
function extractInPage() {
  const lines = html => {
    const t = String(html == null ? '' : html); if (!t.trim()) return [];
    const d = document.createElement('div');
    if (t.indexOf('<') < 0) d.textContent = t; else d.innerHTML = sanitizeRichHTML(t);
    d.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
    d.querySelectorAll('td,th').forEach(c => c.append(' | '));
    d.querySelectorAll('div,p,li,tr,table,h1,h2,h3,h4,h5,h6,ul,ol').forEach(el => { el.prepend('\n'); el.append('\n'); });
    const out = [];
    (d.textContent || '').split('\n').forEach(l => {
      l = l.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/\s*\|\s*$/, '').trim();
      if (l && l !== out[out.length - 1]) out.push(l);
    });
    return out;
  };
  const plain = v => lines(v).join(' ');
  const strip = s => String(s || '').replace(/^["“”']+|["“”']+$/g, '').trim();
  const filled = v => Array.isArray(v) ? v.length > 0 : (v !== undefined && v !== null && (String(v).indexOf('<') >= 0 ? (plain(v) !== '' || /<table/i.test(String(v))) : String(v).trim() !== ''));
  const fmtField = (f, v) => {
    if (Array.isArray(v)) { const sub = f.sub ? '' : ''; return v.join(', ') + sub; }
    if (f.type === 'yn') return v === 'y' ? (f.yes || '예') : (f.no || '아니오');
    if (f.type === 'num') return v + (f.unit || '');
    if (f.type === 'dur') return /^\d+(\.\d+)?$/.test(String(v)) ? v + (f.unit || '') : aiDurLabel(v);   // 소요 시간: 숫자는 "22분", 이내·범위는 "30분 이내"·"차량 40~50분 소요"
    return typeof v === 'string' && v.indexOf('<') >= 0 ? plain(v) : String(v);   // 서식(HTML)이 들어간 값은 글자만
  };
  const placeFacts = (fields, place, skip) => {
    const out = [];
    fields.forEach(f => {
      if (skip.includes(f.k) || f.type === 'prox' || f.type === 'cat') return;
      let v = place[f.k]; if (f.k === 'practice') { if (!filled(v)) return; const items = place.practiceItems; out.push([f.label, v === 'y' ? ((items && items.length ? items.join(', ') : f.yes || '있음')) : (f.no || '없음')]); return; }
      if (f.type === 'dur' && aiDurMax(v) == null) return;   // 분을 다 입력하지 않은 소요 시간은 쓰지 않는다
      if (!filled(v)) return; out.push([f.label, fmtField(f, v)]);
    });
    return out;
  };
  const ymd = x => { const o = dateYMD(x); if (!o) return ''; return `${o.y}.${String(o.m).padStart(2, '0')}.${String(o.d).padStart(2, '0')}(${WEEKDAY_KO[new Date(o.y, o.m - 1, o.d).getDay()]})`; };
  // 요일별 요금 — 부제목(group)은 바로 아래에 금액이 있을 때만 남기고, 구분선(divider)은 뺀다. 기간(start~end)이 있으면 함께 담는다
  const dayRows = list => {
    const out = []; let pending = [];
    (list || []).forEach(d => {
      if (!d) return;
      if (d.kind === 'group') { const g = plain(d.title); if (g) pending.push({ g }); return; }
      if (d.kind === 'divider') { pending = []; return; }          // 금액 없이 구분선으로 끝난 구간의 부제목은 뺀다
      if (Number(d.price) > 0) { out.push(...pending, { day: String(d.day || '').trim(), price: Number(d.price), cur: curOf(d.currency), start: d.start || '', end: d.end || '' }); pending = []; }
    });
    return out;
  };
  const holRows = list => holResolve(list).filter(h => h && !dpIsMarker(h) && Number(h.price) > 0).map(h => ({ date: ymd(h.date), end: h.endDate ? ymd(h.endDate) : '', price: Number(h.price), cur: curOf(h.currency) })).filter(h => h.date);
  const dateList = v => normDayDates(v).dates.map(ymd).filter(Boolean);
  const placeById = (kind, id) => (kind === 'lodge' ? aiPlaces.lodges : aiPlaces.courses).find(x => x.id === id);
  const res = [];
  const cats = [].concat(CATEGORIES.overseas.map(c => ['overseas', c]), CATEGORIES.domestic.map(c => ['domestic', c]));
  cats.forEach(([region, cat]) => {
    getProducts(cat.id).forEach((p, idx) => {
      if (!isProductVisible(p)) return;
      const dom = region === 'domestic';
      const entries = (p.priceEntries || []).filter(e => !e.hidden).map(e => {
        const price = Number(e.salePrice) || 0;
        return {
          headline: plain(e.headline), price, currency: curOf(e.saleCurrency), fromLabel: e.saleFromLabel !== false,
          rounds: plain(e.rounds), stay: plain(e.stay), meals: plain(e.meals), minPeople: plain(e.minPeople),
          dayPrices: dayRows(peEff(p, e, 'dayPrices')), holidayPrices: holRows(peEff(p, e, 'holidayPrices')), dates: dateList(peEff(p, e, 'dayDates')),
          included: lines(e.included), notIncluded: lines(e.notIncluded), precautions: lines(e.precautions),
          ai: e.aiInfo || {}
        };
      });
      const info = aiMergedInfo(p, null, dom);
      const ids = k => { const set = new Set(Array.isArray(info[k]) ? info[k] : []); entries.forEach(e => (e.ai[k] || []).forEach(i => set.add(i))); return [...set]; };
      const courses = ids('courseIds').map(i => placeById('course', i)).filter(Boolean).map(c => ({ name: c.name, facts: placeFacts(AI_COURSE_FIELDS, c, ['name', 'memo']) }));
      const lodges = ids('lodgeIds').map(i => placeById('lodge', i)).filter(Boolean).map(l => ({ name: l.name, facts: placeFacts(AI_LODGE_FIELDS, l, ['name', 'memo', 'lodgeStarSrc']) }));
      const images = [];
      const addImg = (url, cap) => { if (url && !images.some(i => i.url === url)) images.push({ url, caption: plain(cap || '') }); };
      if (p.titleMedia && p.titleMedia.type === 'image') addImg(p.titleMedia.url, '');
      (p.gallery || []).forEach(g => addImg(g.url, g.caption));
      (p.extraGalleries || []).forEach(s => (s.items || []).forEach(g => addImg(g.url, g.caption)));
      const lab = p.labels || {};
      const priceInquiry = priceInquiryText(p);
      const from = Number(p.from) || 0;
      res.push({
        region, catId: cat.id, catKo: cat.ko, catTagline: cat.tagline || '', idx, uid: p.uid,
        title: plain(p.title), titleRegion: plain(p.titleRegion), titleSub: plain(p.titleSub), metaDesc: plain(p.metaDesc), monthsTag: productMonthsLabel(p), periodText: plain(p.nights), nightsCount: plain(stayNightsText(lab.stayNights)), depRegion: plain(p.depRegion),
        rounds: plain(p.rounds), stay: plain(p.stay), meals: plain(p.meals), lodge: lodgeText(p), ticket: ticketText(p),
        airfare: dom ? '' : p.airfareIncluded === 'included' ? '항공 포함' : (p.airfareIncluded === 'excluded' ? '항공 불포함' : ''),
        flightTime: plain(p.flightTime), transferLabel: dom ? '숙소→골프장' : '공항→호텔', transferTime: plain(p.transferTime), hotelToGolfTime: plain(p.hotelToGolfTime),
        minPeople: plain(p.minPeople),
        departAirports: Array.isArray(lab.departureAirport) ? lab.departureAirport : [], arrAirport: plain(lab.arrAirport), flightNo: plain(lab.flightNo),
        departureDay: Array.isArray(lab.departureDay) ? lab.departureDay : [], stayDuration: plain(stayNightsText(lab.stayNights)),
        tags: cardTagEntries(p).map(t => t.plain).filter(Boolean),
        checkpoints: [].concat(lines(p.checkpoint1), lines(p.checkpoint2)),
        priceInquiry: strip(priceInquiry), from, fromCur: curOf(p.fromCurrency), fromLabel: p.fromLabel !== false,
        entries, commonDayPrices: dayRows(p.commonDayPrices), commonHolidayPrices: holRows(p.commonHolidayPrices), commonDates: dateList(p.commonDayDates),
        included: lines(p.commonIncluded), notIncluded: lines(p.commonNotIncluded), precautions: lines(p.commonPrecautions), notes: lines(p.notes), booking: lines(p.bookingPolicy),
        aiFacts: { packageType: info.packageType || '', mealsIncl: info.mealsIncl || [], mealCount: plain(info.mealCount), mealGiven: [['mealB', '조식'], ['mealL', '중식'], ['mealD', '석식']].filter(([k]) => info[k]).map(([k, l]) => `${l} ${aiMealLabel(info[k])}`), paxOk: info.paxOk || [],
          audience: info.audience || [], ageGroups: info.ageGroups || [], cartCaddie: info.cartCaddie || '',
          pros: lines(info.pros), cons: lines(info.cons), rainCancel: lines(info.rainCancel) },
        courses, lodges, images
      });
    });
  });
  const company = [...document.querySelectorAll('.foot-company .fc-line')].map(e => e.textContent.replace(/\s+/g, ' ').trim());
  return { products: res, company, contact: { phone: SITE_CONTACT.phone, kakaoChat: SITE_CONTACT.kakaoChat, kakaoChannel: SITE_CONTACT.kakaoChannel },
    cats: { overseas: CATEGORIES.overseas.map(c => ({ id: c.id, ko: c.ko, tagline: c.tagline || '' })), domestic: CATEGORIES.domestic.map(c => ({ id: c.id, ko: c.ko, tagline: c.tagline || '' })) } };
}

// ── 2) HTML 만들기 ───────────────────────────────────────────
const CSS = `
:root{--navy:#030d26;--navy2:#0f2347;--gold:#b98a24;--gold2:#d8ab45;--ink:#1b2536;--soft:#5b6778;--line:#e3e8f0;--bg:#f7f4ec}
*{box-sizing:border-box}body{margin:0;font-family:'Pretendard','Noto Sans KR',-apple-system,'Malgun Gothic',sans-serif;color:var(--ink);background:var(--bg);line-height:1.7;word-break:keep-all}
a{color:#1d4ed8}header.site{background:linear-gradient(135deg,var(--navy),var(--navy2));color:#fff}
header.site .in{max-width:1000px;margin:0 auto;padding:14px 20px;display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center}
header.site a{color:#fff;text-decoration:none}.brand{font-weight:800;letter-spacing:.08em;font-size:1.05rem}
header.site nav{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.9rem;margin-left:auto}
main{max-width:1000px;margin:0 auto;padding:22px 20px 48px}
.crumbs{font-size:.82rem;color:var(--soft);margin:0 0 14px}.crumbs a{color:var(--soft)}
h1{font-size:1.6rem;line-height:1.35;margin:0 0 6px;color:var(--navy)}h2{font-size:1.2rem;margin:30px 0 10px;padding-left:10px;border-left:5px solid var(--gold2);color:var(--navy)}h3{font-size:1.02rem;margin:18px 0 6px}
.tag{display:inline-block;font-size:.8rem;font-weight:700;padding:2px 10px;border-radius:999px;background:#fff3d6;color:#7a5410;margin:0 6px 6px 0}
.lead{color:var(--soft);margin:0 0 14px}.hero{width:100%;max-height:460px;object-fit:cover;border-radius:16px;background:#dfe4ec;display:block}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:10px 0}
table.facts{width:100%;border-collapse:collapse;font-size:.95rem}table.facts th{width:150px;text-align:left;vertical-align:top;color:var(--soft);font-weight:600;padding:7px 10px 7px 0;border-bottom:1px solid var(--line)}table.facts td{padding:7px 0;border-bottom:1px solid var(--line)}
.price{font-size:1.5rem;font-weight:800;color:var(--navy)}.price small{font-size:.85rem;font-weight:600;color:var(--gold)}
table.rate{width:100%;border-collapse:collapse;font-size:.95rem;margin:6px 0}table.rate th,table.rate td{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}table.rate th{background:#f1f4f9}
.entry{border-top:1px dashed var(--line);margin-top:12px;padding-top:6px}.entry:first-child{border-top:none;margin-top:0}
p.l{margin:3px 0}.muted{color:var(--soft);font-size:.9rem}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin:8px 0}.gallery figure{margin:0}.gallery img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px;background:#dfe4ec;display:block}.gallery figcaption{font-size:.8rem;color:var(--soft);margin-top:3px}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}.cta a{display:inline-block;padding:12px 20px;border-radius:12px;font-weight:800;text-decoration:none;border:1px solid var(--gold);color:#7a5410;background:#fff}.cta a.pri{background:linear-gradient(135deg,var(--gold2),var(--gold));color:#fff;border-color:var(--gold)}
ul.list{list-style:none;margin:0;padding:0}ul.list li{background:#fff;border:1px solid var(--line);border-radius:12px;margin:8px 0}ul.list a{display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:space-between;align-items:baseline;padding:12px 16px;text-decoration:none;color:var(--ink)}ul.list .t{font-weight:700;color:var(--navy)}ul.list .m{color:var(--soft);font-size:.88rem}ul.list .p{font-weight:800;color:var(--navy)}
footer.site{background:var(--navy);color:#cbd5e1;font-size:.82rem;padding:22px 20px}footer.site .in{max-width:1000px;margin:0 auto}footer.site p{margin:3px 0}
@media(max-width:600px){h1{font-size:1.35rem}table.facts th{width:96px}header.site nav{margin-left:0}}`;

// 방문 기록(익명) — 홈페이지(index.html)와 같은 방식으로 tgt_site_events에 남긴다: 유입 도메인·기기·광고 태그(utm)·페이지 경로(상품 페이지면 상품 조회 1건).
// 이름·연락처·IP·쿠키 없음(탭 단위 세션 ID만 sessionStorage에 저장). 관리자 로그인 중·검색 로봇·자동화 브라우저는 기록하지 않고, 저장에 실패해도 페이지 동작에는 영향이 없다.
// 상품 정적 페이지로 들어온 AI·검색 유입이 관리자 통계("AI 검색 유입")에 잡히게 하려는 목적. 홈페이지와 같은 탭 플래그(tgt_sid·tgt_pv)를 써서 한 탭의 방문을 두 번 세지 않는다
function trackScript(track) {
  const url = readConst('SUPABASE_URL') + '/rest/v1/tgt_site_events', key = readConst('SUPABASE_ANON_KEY');
  const prod = track ? JSON.stringify({ product_uid: track.uid, product_title: String(track.title || '').slice(0, 200), product_cat: track.cat, travel_region: track.region }) : 'null';
  return `<script>
(function(){try{
var U=${JSON.stringify(url)},K=${JSON.stringify(key)},P=${prod};
if(navigator.webdriver||/bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i.test(navigator.userAgent||''))return;
for(var i=0;i<localStorage.length;i++){var n=localStorage.key(i);if(/^sb-.+-auth-token$/.test(n)&&localStorage.getItem(n))return;}
var sid=sessionStorage.getItem('tgt_sid');
if(!sid){sid=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);sessionStorage.setItem('tgt_sid',sid);}
sid=sid.slice(0,64);
var path=location.pathname.slice(0,200);
function send(type,row){fetch(U,{method:'POST',keepalive:true,headers:{apikey:K,Authorization:'Bearer '+K,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify([Object.assign({session_id:sid,event_type:type,page:path},row)])}).catch(function(){});}
setTimeout(function(){try{
if(!sessionStorage.getItem('tgt_pv')){sessionStorage.setItem('tgt_pv','1');
var ref='direct';try{if(document.referrer){var h=new URL(document.referrer).hostname.replace(/^www\\./,'');ref=h===location.hostname.replace(/^www\\./,'')?'internal':h;}}catch(e){}
var q=new URLSearchParams(location.search),utm={};['utm_source','utm_medium','utm_campaign'].forEach(function(k){var v=q.get(k);if(v)utm[k.slice(4)]=v.slice(0,40);});
var c={ref:ref.slice(0,80),device:window.matchMedia&&window.matchMedia('(max-width:780px)').matches?'mobile':'desktop',landing:'static'};if(Object.keys(utm).length)c.utm=utm;
send('page_view',{criteria:c});}
if(P){var f='tgt_pw_'+P.product_uid;if(!sessionStorage.getItem(f)){sessionStorage.setItem(f,'1');send('product_view',Object.assign({criteria:{from:'static'}},P));}}
}catch(e){}},1500);
}catch(e){}})();
</script>`;
}

// 페이지별 최종 수정일 자리표시자 — 생성 후 applyModDates()가 "내용이 실제로 바뀐 페이지만" 오늘 날짜로, 그대로인 페이지는 이전 날짜 그대로 채운다
const MOD = '@@MOD@@';
function layout({ title, description, canonicalPath, ogImage, jsonLd, body, crumbs, data, stateDate, track, mainEntityId }) {
  const canonical = ORIGIN + canonicalPath;
  const crumbHtml = crumbs.map((c, i) => i === crumbs.length - 1 ? `<span aria-current="page">${esc(c.name)}</span>` : `<a href="${esc(c.path)}">${esc(c.name)}</a>`).join(' › ');
  const webPage = { '@context': 'https://schema.org', '@type': 'WebPage', '@id': canonical + '#webpage', url: canonical, name: title, description, inLanguage: 'ko-KR', dateModified: MOD,
    isPartOf: { '@id': ORIGIN + '/#website' }, publisher: { '@id': ORIGIN + '/#organization' }, ...(mainEntityId ? { mainEntity: { '@id': mainEntityId } } : {}) };
  const ld = [].concat(jsonLd || [], webPage, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.path) })) });
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta property="og:type" content="website">
<meta property="og:site_name" content="THE GOLF TREND">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(abs(ogImage))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(abs(ogImage))}">
<link rel="icon" href="/favicon.ico">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<header class="site"><div class="in"><a class="brand" href="/">THE GOLF TREND</a>
<nav aria-label="주요 메뉴"><a href="/golf/">골프 패키지 전체</a><a href="/golf/overseas/">해외 골프여행</a><a href="/golf/domestic/">국내 골프여행</a><a href="/">홈페이지</a></nav></div></header>
<main>
<p class="crumbs">${crumbHtml}</p>
${body}
</main>
<footer class="site"><div class="in">
${data.company.map(l => `<p>${esc(l)}</p>`).join('\n')}
<p>이 페이지 최종 수정일 <time datetime="${MOD}">${MOD}</time> · 등록 정보 기준일 ${esc(stateDate)} · 요금·일정은 변동될 수 있으니 상담 시 최종 확인해 주세요.</p>
</div></footer>
${trackScript(track)}
</body>
</html>
`;
}

// 상담 버튼: 검색엔진이 '/?p=…' 주소를 따라가면 같은 홈페이지의 중복 주소로 잡혀 Search Console에 '대체 페이지·리디렉션' 항목이 쌓인다.
//   그래서 링크 주소는 홈(/#booking)으로 두고, 사람이 누르면 자바스크립트로 해당 상품 상세(/?p=…)를 연다.
const cta = (p, data) => `<div class="cta">
<a class="pri" href="/#booking" onclick="location.href='/?p=${encodeURIComponent(p.catId)}:${p.idx}#booking';return false" rel="nofollow">상담 신청 · 자세히 보기</a>
<a href="tel:${esc(data.contact.phone)}">전화 상담 ${esc(data.contact.phone)}</a>
<a href="${esc(data.contact.kakaoChat)}" target="_blank" rel="noopener">카카오톡 상담</a></div>`;

const titleFull = p => (p.title + (p.monthsTag ? ` 【${p.monthsTag}】` : '')).trim();
// 관리자 '지역명 · 제목보조(Sub-Title)' — 검색·AI 검색에서 상품명을 더 구체적으로 알아보도록 <title>·구조화 데이터 이름 앞에 붙인다(비어 있으면 기존 그대로)
const kickerOf = p => [p.titleRegion, p.titleSub].filter(Boolean).join(' · ');
const titleSeo = p => [kickerOf(p), titleFull(p)].filter(Boolean).join(' ');
const regionName = r => r === 'overseas' ? '해외 골프여행' : '국내 골프여행';
// 최저가 — 페이지에 보이는 모든 금액(홈페이지 표시가·요금 항목·요일별 요금) 중 가장 낮은 값. 가격 문의 상품은 금액을 쓰지 않는다
// 화폐가 섞여 있으면 환율 환산 없이 비교할 수 없으므로 원화 금액을 우선하고, 원화가 없으면 처음 나온 화폐 안에서만 비교한다
function lowestInfo(p) {
  if (p.priceInquiry) return { n: 0, cur: 'KRW' };
  const items = [[p.from, p.fromCur]].concat(p.entries.map(e => [e.price, e.currency]), p.entries.reduce((a, e) => a.concat(e.dayPrices.map(d => [d.price || 0, d.cur])), []), p.commonDayPrices.map(d => [d.price || 0, d.cur])).filter(x => x[0] > 0);
  if (!items.length) return { n: 0, cur: 'KRW' };
  const cur = items.some(x => curOf(x[1]) === 'KRW') ? 'KRW' : curOf(items[0][1]);
  return { n: Math.min(...items.filter(x => curOf(x[1]) === cur).map(x => x[0])), cur };
}
function lowestPrice(p) { return lowestInfo(p).n; }
const lowestCur = p => lowestInfo(p).cur;
const priceText = p => { if (p.priceInquiry) return p.priceInquiry; const lo = lowestPrice(p); return lo > 0 ? `${money(lo, lowestCur(p))}${p.fromLabel ? ' ~부터' : ''}` : ''; };

function descOf(p) {
  const lo = lowestPrice(p);
  const bits = [p.nightsCount, p.rounds, p.lodge, p.airfare, p.monthsTag ? `추천 시기 ${p.monthsTag}` : '', lo > 0 ? `${money(lo, lowestCur(p))}${p.fromLabel ? '~' : ''}` : ''].filter(Boolean);
  // [수정] 검색·AI 답변이 바로 인용할 수 있게 "지역 · 상품명 — 일정·라운드·숙소·항공·시기·요금" 사실을 맨 앞에 두고,
  // 관리자가 입력한 '요약 설명(Meta Description)' 문장은 뒤에 붙인다(맨 앞의 · 같은 구분 기호는 떼고, 150자에서 자른다)
  const head = `${p.catKo} 골프여행 ${p.title}${bits.length ? ' — ' + bits.join(' · ') : ''}.`;
  const sum = p.metaDesc ? tidy(p.metaDesc).replace(/^[·•\-\s]+/, '').replace(/\s+[·•]\s+/g, ', ') : '';
  return clip(sum ? `${head} ${sum}` : `${head} 상담·예약 THE GOLF TREND.`, 150);
}

// 자주 묻는 질문 — 등록된 값으로 답할 수 있는 질문만 만든다(값이 없으면 그 질문은 만들지 않는다). 화면에 보이는 문장 그대로 FAQPage 구조화 데이터에 넣는다.
// 등록값은 자유 입력이라 "항목: 값" 형태로 그대로 옮긴다(문장으로 풀어 쓰면 값의 뜻을 바꿀 수 있음). 이모지·보이지 않는 문자만 걷어 낸다.
const tidy = s => String(s == null ? '' : s).replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}​-‍️➣➢]/gu, '').replace(/\s+/g, ' ').replace(/\s+([,.)])/g, '$1').trim();
function faqFor(p, data) {
  const qa = [];
  const add = (q, a) => { a = tidy(a); if (a) qa.push([q, a]); };
  const kv = pairs => pairs.filter(([, v]) => tidy(v)).map(([k, v]) => `${k}: ${tidy(v).replace(/[.。]$/, '')}.`).join(' ');
  const lo = lowestPrice(p);
  // 1) 요금
  // [수정] 국내 상품은 항공이 없으므로 항공 표현을 쓰지 않는다(해외 상품만 항공사별 출발 요일·시간·항공 좌석 요금 언급)
  if (p.priceInquiry) add('요금은 얼마인가요?', p.region === 'domestic'
    ? `이 상품의 요금은 "${tidy(p.priceInquiry)}"로 등록되어 있습니다. 요금은 출발일·인원·숙박 구성에 따라 달라지고, 골프장의 티타임·객실 상황과 현지 파트너사의 일정·잔여 상황을 실시간으로 확인해야 정확한 금액을 안내할 수 있어 상담에서 안내해 드립니다. 실시간 상담에서 희망 출발일과 인원을 알려 주시면 확인 후 안내드립니다.`
    : `이 상품의 요금은 "${tidy(p.priceInquiry)}"로 등록되어 있습니다. 요금은 출발일·인원·항공(항공사별 출발 요일·출발 시간)·숙박 구성에 따라 달라지고, 골프장과 현지 파트너사의 일정·잔여 상황, 항공 좌석 요금을 실시간으로 확인해야 정확한 금액을 안내할 수 있어 상담에서 안내해 드립니다. 실시간 상담에서 희망 출발일과 인원을 알려 주시면 확인 후 안내드립니다.`);
  else if (lo > 0) add('요금은 얼마인가요?', `이 페이지에 등록된 요금 중 가장 낮은 금액은 ${money(lo, lowestCur(p))}${p.fromLabel ? ' ~부터' : ''}입니다. 출발 요일·시기·구성에 따라 달라지므로 아래 요금 안내를 확인해 주세요.`);
  // 2) 출발 인원 (예: 2인 출발)
  const pax = p.aiFacts.paxOk || [];
  if (pax.length) {
    add('2인 출발이 가능한가요?', [pax.includes('2인') ? '네, 2인 출발이 가능합니다.' : '2인 출발은 등록되어 있지 않아 상담 시 확인이 필요합니다.', `등록된 출발 가능 인원: ${pax.join(', ')}.`, p.minPeople ? `최소 출발 인원은 ${p.minPeople}명 이상으로 등록되어 있습니다.` : ''].filter(Boolean).join(' '));
  } else if (p.minPeople) {
    add('2인 출발이 가능한가요?', [`등록된 최소 출발 인원은 ${p.minPeople}명 이상입니다.`, p.minPeople <= 2 ? '2인 출발이 가능합니다.' : '2인 출발은 상담 시 확인해 주세요.'].join(' '));
  }
  // 2-1) 추천 대상
  add('어떤 분께 추천하나요?', kv([['추천 대상', p.aiFacts.audience.join(', ')], ['추천 연령대', p.aiFacts.ageGroups.join(', ')]]));
  // 3) 일정·구성
  add('일정과 구성은 어떻게 되나요?', kv([['일정', p.nightsCount], ['골프 라운드', p.rounds], ['숙박', p.stay], ['숙소 위치', p.lodge], ['식사', p.meals]]));
  // 4) 출발 시기 (기간 칸은 관리자가 날짜·일정 등 자유롭게 적으므로 "등록된 기간"으로 그대로 옮김)
  add('언제 출발할 수 있나요?', kv([['출발 요일', p.departureDay.join(', ')], ['등록된 기간', p.periodText], ['추천 판매 시기', p.monthsTag]]));
  // 5) 항공 — 국내 상품은 항공이 없으므로 질문을 만들지 않는다
  if (p.region !== 'domestic') add('항공권이 포함되어 있나요?', kv([['항공', p.airfare], ['출발 공항', p.departAirports.join(', ')], ['도착 공항', p.arrAirport], ['비행 시간', p.flightTime]]));
  // 6) 이동
  add('이동 시간은 얼마나 걸리나요?', kv([[`${p.transferLabel} 이동`, p.transferTime], ['호텔→골프장 이동', p.hotelToGolfTime]]));
  // 6-1) 카트·캐디
  add('카트와 캐디는 어떻게 되나요?', kv([['카트·캐디 방식', p.aiFacts.cartCaddie]]));
  // 7) 포함·불포함 (공통 항목이 없으면 요금 항목별로)
  const listAns = (common, key) => common.length ? common.map(tidy).filter(Boolean).join(' / ')
    : p.entries.filter(e => e[key].length).map(e => `${tidy(e.headline) || '요금 항목'}: ${e[key].map(tidy).filter(Boolean).join(' / ')}`).join(' // ');
  add('포함 사항은 무엇인가요?', listAns(p.included, 'included'));
  add('불포함 사항은 무엇인가요?', listAns(p.notIncluded, 'notIncluded'));
  // 7-1) 장점·유의할 점, 우천·취소
  add('장점과 유의할 점은 무엇인가요?', kv([['장점', p.aiFacts.pros.join(' / ')], ['유의할 점', p.aiFacts.cons.join(' / ')]]));
  add('우천·취소 시에는 어떻게 되나요?', p.aiFacts.rainCancel.join(' '));
  // 8) 상담
  add('예약·상담은 어떻게 하나요?', [data.contact.phone && `전화 ${data.contact.phone}`, data.contact.kakaoChat && (data.contact.phone ? '또는 카카오톡 상담으로' : '카카오톡 상담으로'), '문의하실 수 있습니다. 요금·일정은 변동될 수 있어 상담 시 최종 확인이 필요합니다.'].filter(Boolean).join(' '));
  return qa;
}

function productPage(p, data, stateDate) {
  const code = codeOf(p.uid), pagePath = urlProduct(p.catId, code), url = ORIGIN + pagePath;
  const rows = [];
  const add = (k, v) => { if (v !== undefined && v !== null && String(v).trim() !== '') rows.push(`<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`); };
  add('지역', `${regionName(p.region)} › ${p.catKo}`);
  add('일정', p.nightsCount); add('출발 지역', p.depRegion); add('출발 가능 기간', p.periodText); add('추천 판매 시기', p.monthsTag);
  add('출발 요일', p.departureDay.join(', ')); add('골프 라운드', p.rounds); add('숙박', p.stay); add('숙소 위치', p.lodge); add('식사', p.meals);
  if (p.region !== 'domestic') { add('항공', p.airfare); add('출발 공항', p.departAirports.join(', ')); add('도착 공항', p.arrAirport); add('항공편', p.flightNo); }
  add('비행 시간', p.flightTime); add(p.transferLabel + ' 이동', p.transferTime); add('호텔→골프장 이동', p.hotelToGolfTime);
  add('최소 출발 인원', p.minPeople ? `${p.minPeople}명 이상` : ''); if (p.region !== 'domestic') add('항공 발권', p.ticket);
  add('상품 구성', p.aiFacts.packageType); add('포함 식사', p.aiFacts.mealsIncl.join(', ')); add('식사제공', p.aiFacts.mealGiven.join(', ')); add('포함 식사 횟수', p.aiFacts.mealCount); add('출발 가능 인원', p.aiFacts.paxOk.join(', '));
  add('추천 대상', p.aiFacts.audience.join(', ')); add('추천 연령대', p.aiFacts.ageGroups.join(', ')); add('카트·캐디 방식', p.aiFacts.cartCaddie);
  add(p.priceInquiry ? '요금' : '최저가', priceText(p));
  if (!p.priceInquiry && p.from > 0 && (p.from !== lowestPrice(p) || p.fromCur !== lowestCur(p))) add('홈페이지 표시 대표가', `${money(p.from, p.fromCur)}${p.fromLabel ? ' ~부터' : ''}`);

  const priced = p.entries.filter(e => e.price > 0);
  // 같은 문장이 "참고 사항"과 "유의 사항"에 두 번 나오지 않게(체크포인트에 이미 있는 줄은 뺀다)
  const seen = new Set(p.checkpoints);
  const uniq = ls => ls.filter(l => !seen.has(l));
  const precautions = uniq(p.precautions);
  const hasPeriod = rows => rows.some(r => r.start || r.end);
  const priceTables = (day, hol, dates) => {
    const out = [];
    if (day.length) {
      const per = hasPeriod(day), cols = per ? 3 : 2;
      out.push(`<table class="rate"><thead><tr><th>출발 요일</th>${per ? '<th>적용 기간</th>' : ''}<th>1인 요금</th></tr></thead><tbody>${day.map(d => d.g ? `<tr><th colspan="${cols}">${esc(d.g)}</th></tr>` : `<tr><td>${esc(d.day)}</td>${per ? `<td>${esc([d.start, d.end].filter(Boolean).join(' ~ ').replace(/-/g, '.'))}</td>` : ''}<td>${money(d.price, d.cur)}</td></tr>`).join('')}</tbody></table>`);
    }
    if (hol.length) out.push(`<table class="rate"><thead><tr><th>공휴일·지정일</th><th>1인 요금</th></tr></thead><tbody>${hol.map(h => `<tr><td>${esc(h.date + (h.end ? ' ~ ' + h.end : ''))}</td><td>${h.cur !== 'KRW' ? '+' : ''}${money(h.price, h.cur)}</td></tr>`).join('')}</tbody></table>`);
    if (dates.length) out.push(`<p class="muted">지정 출발일: ${esc(dates.join(', '))}</p>`);
    return out.join('');
  };
  const entryHtml = p.entries.map(e => {
    const parts = [];
    const meta = [e.rounds && `라운드 ${e.rounds}`, e.stay && `숙박 ${e.stay}`, e.meals && `식사 ${e.meals}`, e.minPeople && `최소 ${e.minPeople}명`].filter(Boolean).join(' · ');
    if (meta) parts.push(`<p class="muted">${esc(meta)}</p>`);
    parts.push(priceTables(e.dayPrices, e.holidayPrices, e.dates));
    const block = (label, ls) => ls.length ? `<h3>${label}</h3>${ls.map(l => `<p class="l">${esc(l)}</p>`).join('')}` : '';
    parts.push(block('포함 사항', e.included), block('불포함 사항', e.notIncluded), block('유의 사항', e.precautions));
    return `<div class="entry"><h3>${esc(e.headline || '요금 항목')}${e.price > 0 ? ` — <span class="price">${money(e.price, e.currency)}<small>${e.fromLabel ? ' ~부터' : ''}</small></span>` : ''}</h3>${parts.join('')}</div>`;
  }).join('');

  const kv = (label, facts) => facts.length ? `<table class="facts"><tbody>${facts.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>` : '';
  const places = (items, label) => items.length ? `<h2>${label}</h2>${items.map(i => `<div class="card"><h3 style="margin-top:0">${esc(i.name)}</h3>${kv('', i.facts) || '<p class="muted">등록된 상세 정보가 없습니다.</p>'}</div>`).join('')}` : '';
  const textBlock = (h, ls) => ls.length ? `<h2>${h}</h2><div class="card">${ls.map(l => `<p class="l">${esc(l)}</p>`).join('')}</div>` : '';
  const alt = (img, i) => `${p.catKo} ${p.title} — ${img.caption ? `${img.caption} ${i + 1}` : `골프 패키지 이미지 ${i + 1}`}`;
  const gallery = p.images.length ? `<h2>사진</h2><div class="gallery">${p.images.slice(0, 12).map((img, i, arr) => `<figure><img src="${esc(img.url)}" alt="${esc(alt(img, i))}" loading="lazy" decoding="async" width="640" height="400">${img.caption && (i === 0 || arr[i - 1].caption !== img.caption) ? `<figcaption>${esc(img.caption)}</figcaption>` : ''}</figure>`).join('')}</div>` : '';
  const hero = p.images[0] ? `<img class="hero" src="${esc(p.images[0].url)}" alt="${esc(alt(p.images[0], 0))}" fetchpriority="high" decoding="async">` : '';

  const af = p.aiFacts;
  const prosCons = (af.pros.length || af.cons.length) ? `<h2>장점과 유의할 점</h2><div class="card">${af.pros.length ? `<h3 style="margin-top:0">장점</h3><ul>${af.pros.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${af.cons.length ? `<h3${af.pros.length ? '' : ' style="margin-top:0"'}>유의할 점</h3><ul>${af.cons.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}</div>` : '';
  const faq = faqFor(p, data);
  const faqHtml = faq.length ? `<h2>자주 묻는 질문</h2><div class="card faq">${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p class="l">${esc(a)}</p>`).join('')}</div>` : '';
  const body = `<h1>${esc(p.title)}</h1>
<p class="lead">${[kickerOf(p), p.catKo, p.monthsTag && `추천 시기 ${p.monthsTag}`].filter(Boolean).map(esc).join(' · ')}</p>
${p.metaDesc ? `<p>${esc(p.metaDesc)}</p>` : ''}
${p.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}
${hero}
<h2>한눈에 보기</h2><div class="card"><table class="facts"><tbody>${rows.join('')}</tbody></table></div>
${p.checkpoints.length ? `<div class="card">${p.checkpoints.map(l => `<p class="l">${esc(l)}</p>`).join('')}</div>` : ''}${prosCons ? '\n' + prosCons : ''}
${cta(p, data)}
${(p.entries.length || p.commonDayPrices.length || p.commonHolidayPrices.length) ? `<h2>요금 안내</h2><div class="card">${entryHtml}${(!p.entries.length) ? priceTables(p.commonDayPrices, p.commonHolidayPrices, p.commonDates) : ''}</div>` : ''}
${places(p.courses, '골프장 정보')}${places(p.lodges, '숙소 정보')}
${textBlock('포함 사항', p.included)}${textBlock('불포함 사항', p.notIncluded)}${textBlock('참고 사항', p.notes)}${textBlock('유의 사항', precautions)}${textBlock('우천·취소 규정 요약', p.aiFacts.rainCancel)}${textBlock('예약·취소 안내', p.booking)}
${faqHtml}
${gallery}
${cta(p, data)}`;

  const image = p.images[0] ? p.images[0].url : '/assets/og-thumbnail.jpg';
  const low = lowestPrice(p);
  const offers = low > 0 ? {
    '@type': 'AggregateOffer', priceCurrency: lowestCur(p), lowPrice: low, offerCount: Math.max(1, priced.length),
    ...(priced.length ? { offers: priced.map(e => ({ '@type': 'Offer', name: e.headline || '요금 항목', price: e.price, priceCurrency: e.currency, url })) } : {}),
    seller: { '@type': 'Organization', '@id': ORIGIN + '/#organization', name: '(주)더골프트렌드', url: ORIGIN + '/' }
  } : undefined;
  const props = [['일정', p.nightsCount], ['골프 라운드', p.rounds], ['숙박', p.stay], ['숙소 위치', p.lodge], ['식사', p.meals], ['항공', p.region === 'domestic' ? '' : p.airfare], ['추천 판매 시기', p.monthsTag], ['최소 출발 인원', p.minPeople ? `${p.minPeople}명 이상` : ''], ['추천 대상', p.aiFacts.audience.join(', ')], ['추천 연령대', p.aiFacts.ageGroups.join(', ')], ['카트·캐디 방식', p.aiFacts.cartCaddie]]
    .filter(([, v]) => v).map(([name, value]) => ({ '@type': 'PropertyValue', name, value }));
  const product = { '@context': 'https://schema.org', '@type': 'Product', '@id': url + '#product', name: titleSeo(p), description: descOf(p), url, sku: code,
    image: p.images.slice(0, 6).map(i => abs(i.url)), category: `${regionName(p.region)} > ${p.catKo}`, brand: { '@type': 'Brand', name: 'THE GOLF TREND' },
    ...(props.length ? { additionalProperty: props } : {}), ...(offers ? { offers } : {}) };

  const crumbs = [{ name: '홈', path: '/' }, { name: regionName(p.region), path: `/golf/${p.region}/` }, { name: p.catKo, path: `/golf/${p.catId}/` }, { name: titleFull(p), path: pagePath }];
  return { path: pagePath, html: layout({ title: `${titleSeo(p)} | ${p.catKo} 골프여행 패키지 - THE GOLF TREND`, description: descOf(p), canonicalPath: pagePath, ogImage: image, track: { uid: p.uid, title: p.title, cat: p.catId, region: p.region }, jsonLd: faq.length ? [product, { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : product, body, crumbs, data, stateDate, mainEntityId: url + '#product' }) };
}

function listItems(ps) {
  return `<ul class="list">${ps.map(p => `<li><a href="${urlProduct(p.catId, codeOf(p.uid))}"><span class="t">${esc(titleFull(p))}</span><span class="m">${esc([p.nightsCount, p.rounds, p.lodge].filter(Boolean).join(' · '))}</span><span class="p">${esc(priceText(p))}</span></a></li>`).join('')}</ul>`;
}

function listPage({ pathName, title, h1, lead, sections, crumbs, data, stateDate, image, ldItems }) {
  const body = `<h1>${esc(h1)}</h1><p class="lead">${esc(lead)}</p>${sections}`;
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: h1, numberOfItems: ldItems.length, itemListElement: ldItems.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: titleFull(p), url: ORIGIN + urlProduct(p.catId, codeOf(p.uid)) })) };
  return { path: pathName, html: layout({ title, description: clip(lead, 150), canonicalPath: pathName, ogImage: image || '/assets/og-thumbnail.jpg', jsonLd: itemList, body, crumbs, data, stateDate }) };
}

function build(data, stateDate) {
  const pages = [];
  const all = data.products;
  const by = { overseas: all.filter(p => p.region === 'overseas'), domestic: all.filter(p => p.region === 'domestic') };
  const catName = id => (data.cats.overseas.concat(data.cats.domestic).find(c => c.id === id) || {}).ko || id;
  all.forEach(p => pages.push(productPage(p, data, stateDate)));
  const sectionsFor = (region, ps) => data.cats[region].filter(c => ps.some(p => p.catId === c.id)).map(c => `<h2><a href="/golf/${c.id}/" style="color:inherit;text-decoration:none">${esc(c.ko)}</a></h2>${c.tagline ? `<p class="muted">${esc(c.tagline)}</p>` : ''}${listItems(ps.filter(p => p.catId === c.id))}`).join('');
  const img = ps => (ps.find(p => p.images[0]) || { images: [{ url: '/assets/og-thumbnail.jpg' }] }).images[0].url;

  ['overseas', 'domestic'].forEach(region => {
    const ps = by[region]; if (!ps.length) return;
    pages.push(listPage({ pathName: `/golf/${region}/`, title: `${regionName(region)} 패키지 ${ps.length}개 | THE GOLF TREND`, h1: `${regionName(region)} 골프 패키지`,
      lead: `THE GOLF TREND가 상담·예약을 받는 ${regionName(region)} 골프 패키지 ${ps.length}개입니다. 요금·일정은 상품 페이지에서 확인하세요.`,
      sections: sectionsFor(region, ps), crumbs: [{ name: '홈', path: '/' }, { name: regionName(region), path: `/golf/${region}/` }], data, stateDate, image: img(ps), ldItems: ps }));
  });
  data.cats.overseas.concat(data.cats.domestic).forEach(c => {
    const ps = all.filter(p => p.catId === c.id); if (!ps.length) return;
    const region = ps[0].region;
    pages.push(listPage({ pathName: `/golf/${c.id}/`, title: `${c.ko} 골프여행 패키지 ${ps.length}개 | THE GOLF TREND`, h1: `${c.ko} 골프여행 패키지`,
      lead: `${c.tagline ? c.tagline + ' — ' : ''}${c.ko} 골프 패키지 ${ps.length}개의 일정·요금·포함 사항을 확인하세요.`,
      sections: listItems(ps), crumbs: [{ name: '홈', path: '/' }, { name: regionName(region), path: `/golf/${region}/` }, { name: c.ko, path: `/golf/${c.id}/` }], data, stateDate, image: img(ps), ldItems: ps }));
  });
  pages.push(listPage({ pathName: '/golf/', title: `골프 패키지 전체 ${all.length}개 — 국내·해외 골프여행 | THE GOLF TREND`, h1: '국내·해외 골프 패키지 전체 목록',
    lead: `(주)더골프트렌드가 상담·예약을 받는 국내·해외 골프여행 패키지 ${all.length}개입니다. 상품마다 일정·요금·포함 사항·골프장과 숙소 정보를 확인할 수 있습니다.`,
    sections: ['overseas', 'domestic'].filter(r => by[r].length).map(r => `<h2><a href="/golf/${r}/" style="color:inherit;text-decoration:none">${regionName(r)}</a></h2>${data.cats[r].filter(c => by[r].some(p => p.catId === c.id)).map(c => `<h3><a href="/golf/${c.id}/">${esc(c.ko)}</a></h3>${listItems(by[r].filter(p => p.catId === c.id))}`).join('')}`).join(''),
    crumbs: [{ name: '홈', path: '/' }, { name: '골프 패키지 전체', path: '/golf/' }], data, stateDate, image: img(all), ldItems: all }));
  return pages;
}

// 페이지별 최종 수정일 — 새로 만든 페이지 내용이 기존 페이지와(날짜 자리만 빼고) 똑같으면 이전 날짜를 그대로 두고,
// 달라졌거나 처음 만든 페이지는 오늘(KST) 날짜로 한다. 그래서 상품을 고치지 않은 페이지의 날짜는 바뀌지 않는다
const DATE_RE = /"dateModified":"(\d{4}-\d{2}-\d{2})"/;
// 사이트 공통 '등록 정보 기준일'(상품을 하나만 고쳐도 모든 페이지에서 바뀜)도 비교에서 뺀다 — 그래야 실제로 내용이 바뀐 페이지만 수정일이 갱신된다
const normMod = h => h.replace(/"dateModified":"\d{4}-\d{2}-\d{2}"/g, `"dateModified":"${MOD}"`).replace(/<time datetime="\d{4}-\d{2}-\d{2}">\d{4}-\d{2}-\d{2}<\/time>/g, `<time datetime="${MOD}">${MOD}</time>`).replace(/등록 정보 기준일 \d{4}-\d{2}-\d{2}/g, '등록 정보 기준일 ' + MOD);
function applyModDates(pages, today) {
  pages.forEach(pg => {
    const f = path.join(ROOT, pg.path, 'index.html');
    let date = today;
    if (fs.existsSync(f)) {
      const old = fs.readFileSync(f, 'utf8'), m = DATE_RE.exec(old);
      if (m && normMod(old) === normMod(pg.html)) date = m[1];
    }
    pg.modDate = date;
    pg.html = pg.html.split(MOD).join(date);
  });
}
function sitemap(pages, stateDate) {
  const rank = p => p.path === '/golf/' ? 0 : (/^\/golf\/(overseas|domestic)\/$/.test(p.path) ? 1 : (p.path.split('/').length === 4 ? 2 : 3));
  const sorted = pages.slice().sort((a, b) => rank(a) - rank(b) || a.path.localeCompare(b.path));
  const latest = pages.reduce((m, p) => (p.modDate > m ? p.modDate : m), stateDate);   // 홈은 목록·상품 중 가장 최근 수정일
  const urls = [{ loc: ORIGIN + '/', lastmod: latest }].concat(sorted.map(p => ({ loc: ORIGIN + p.path, lastmod: p.modDate || stateDate })));
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- 자동 생성: scripts/build-seo-pages.js — 직접 고치지 마세요(다음 실행 때 덮어씁니다) -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
}

// llms.txt — AI가 사이트 구조와 주요 페이지를 빨리 파악하도록 돕는 요약(회사 소개 + 국가별 상품 목록). 화면에 등록된 값만 사용한다.
function llmsTxt(data, stateDate) {
  const all = data.products;
  const by = r => all.filter(p => p.region === r);
  const seg = data.company.join(' · ').split(' · ').map(x => x.trim()).filter(x => x && !/계좌번호|책임자|보증보험|보증금|증서/.test(x));
  const line = p => {
    const meta = [p.nightsCount, p.rounds, p.lodge, p.airfare].filter(Boolean).join(' · ');
    const price = priceText(p);
    const extra = [meta, price].filter(Boolean).join(' · ');
    return `- [${titleFull(p).replace(/[\[\]]/g, m => m === '[' ? '(' : ')')}](${ORIGIN}${urlProduct(p.catId, codeOf(p.uid))})${extra ? ': ' + extra : ''}`;
  };
  const out = [];
  out.push('# THE GOLF TREND (더골프트렌드)', '');
  out.push(`> (주)더골프트렌드가 상담·예약을 받는 국내·해외 골프여행 패키지 ${all.length}개의 안내입니다. 상품마다 일정·요금·포함 사항·골프장과 숙소 정보를 확인할 수 있습니다. 요금·일정은 변동될 수 있으니 상담 시 최종 확인이 필요합니다. (등록 정보 기준일 ${stateDate})`, '');
  out.push('## 회사·상담', '');
  seg.forEach(x => out.push(`- ${x}`));
  if (data.contact.phone) out.push(`- 전화 상담: ${data.contact.phone}`);
  if (data.contact.kakaoChat) out.push(`- 카카오톡 상담: ${data.contact.kakaoChat}`);
  out.push('', '## 주요 페이지', '');
  out.push(`- [홈페이지](${ORIGIN}/): 회사 소개와 상담 안내`);
  out.push(`- [골프 패키지 전체 목록](${ORIGIN}/golf/): 국내·해외 상품 ${all.length}개`);
  ['overseas', 'domestic'].forEach(r => { if (by(r).length) out.push(`- [${regionName(r)}](${ORIGIN}/golf/${r}/): ${by(r).length}개`); });
  ['overseas', 'domestic'].forEach(r => {
    if (!by(r).length) return;
    out.push('', `## ${regionName(r)}`);
    data.cats[r].filter(c => by(r).some(p => p.catId === c.id)).forEach(c => {
      const ps = by(r).filter(p => p.catId === c.id);
      out.push('', `### [${c.ko}](${ORIGIN}/golf/${c.id}/) (${ps.length}개)`, '');
      ps.forEach(p => out.push(line(p)));
    });
  });
  out.push('');
  return out.join('\n');
}

(async () => {
  const state = await loadSiteState();
  const stateDate = kstDate(state.updated_at || new Date().toISOString());
  const data = await extract(state);
  if (!data.products.length) throw new Error('노출할 상품이 0개입니다 — 데이터를 확인하세요(기존 페이지는 건드리지 않고 중단)');
  const pages = build(data, stateDate);
  applyModDates(pages, kstDate(new Date().toISOString()));   // 기존 페이지를 지우기(rmSync) 전에 비교해야 한다
  // 안전장치: 데이터를 일부만 받아 와서 기존 상품 페이지가 대량으로 사라지는 일을 막는다(정말 줄이려면 SEO_ALLOW_SHRINK=1)
  const prev = fs.existsSync(OUT) ? fs.readdirSync(OUT, { withFileTypes: true }).filter(d => d.isDirectory()).reduce((n, d) => n + fs.readdirSync(path.join(OUT, d.name), { withFileTypes: true }).filter(x => x.isDirectory()).length, 0) : 0;
  if (prev >= 4 && data.products.length < prev / 2 && !process.env.SEO_ALLOW_SHRINK) throw new Error(`상품이 ${prev}개에서 ${data.products.length}개로 절반 넘게 줄어 중단합니다(의도한 것이면 SEO_ALLOW_SHRINK=1로 다시 실행)`);
  fs.rmSync(OUT, { recursive: true, force: true });
  pages.forEach(p => { const f = path.join(ROOT, p.path, 'index.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, p.html); });
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap(pages, stateDate));
  fs.writeFileSync(path.join(ROOT, 'llms.txt'), llmsTxt(data, stateDate));
  // GitHub Actions 워크플로우(build-seo-pages.yml)는 'git add golf sitemap.xml'만 하므로, llms.txt가 바뀐 채 add되지 않으면 이어지는
  // 'git pull --rebase'가 "You have unstaged changes"(종료 코드 128)로 실패했다 — Actions에서 돌 때는 llms.txt도 직접 스테이징해 함께 커밋되게 한다
  if (process.env.GITHUB_ACTIONS === 'true') {
    try { require('child_process').execFileSync('git', ['add', 'llms.txt'], { cwd: ROOT, stdio: 'inherit' }); }
    catch (e) { console.warn('llms.txt 스테이징 실패(무시):', e.message); }
  }
  const cnt = { overseas: data.products.filter(p => p.region === 'overseas').length, domestic: data.products.filter(p => p.region === 'domestic').length };
  console.log(`상품 ${data.products.length}개(해외 ${cnt.overseas} · 국내 ${cnt.domestic}) → 페이지 ${pages.length}개, 기준일 ${stateDate}`);
})().catch(e => { console.error('생성 실패:', e.message); process.exit(1); });
