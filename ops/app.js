import * as db from './data.js?v=0a5f4135fe';
import { goods, money, extraQty, EXTRA } from './goods.js?v=0a5f4135fe';
import { settle } from './settle.js?v=0a5f4135fe';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const won = n => Number(n).toLocaleString('ko-KR') + '원';
const num = s => Number(String(s).replace(/[^\d-]/g, '')) || 0;
const day = s => { const d = new Date(s + 'T00:00Z'); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} (${'일월화수목금토'[d.getUTCDay()]})`; };
const gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

const FILTERS = [
  ['all', '전체', () => true], ['late', '잔금 지남', b => b.overdue], ['dep', '예약금 대기', b => b.booking_status === '예약대기'],
  ['ok', '확정', b => b.booking_status === '예약확정'], ['end', '완료·취소', b => ['출발완료', '예약취소'].includes(b.booking_status)]];
const VIEWS = { list: ['RESERVATIONS', '예약 목록'], sheet: ['EVENT SHEET', '행사표'], plan: ['SCHEDULE', '일정과 인원'], move: ['TRANSPORT', '배차'], goods: ['PRODUCTS & RATES', '상품과 요금'], settle: ['SETTLEMENT', '정산'] };
const ICONS = { // 네이비 윤곽선에 골드 포인트
  all: '<ellipse cx="12" cy="19" rx="9" ry="2.6"/><path d="M10 19V3"/><path class="g" d="M10 3.4l7 2.8-7 2.8"/><circle class="g" cx="15.6" cy="17" r="1.5"/>', late: '<circle cx="12" cy="12.5" r="8.5"/><path class="g" d="M12 7.5v5l3.4 2"/>', dep: '<rect x="3" y="6" width="18" height="13" rx="2.4"/><path d="M3 10.2h18"/><path class="g" d="M6.5 15h4"/>',
  ok: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.4"/><path d="M8 3v4M16 3v4M3.5 9.6h17"/><path class="g" d="M8.6 14.8l2.4 2.3 4.4-4.6"/>', end: '<rect x="3.5" y="8" width="17" height="12" rx="2.4"/><path d="M9 8V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V8"/><path class="g" d="M3.5 13.4h17"/>' };
const CHANNELS = ['전화', '카카오톡', '문자', '홈페이지', '방문', '기타'];
const DAYS = 42;   // 일정 화면에 보이는 날 수 (6주)
let S = { filter: 'all', q: '', sel: null, view: 'list', from: null, day: null, area: '', wait: false, open: [], past: false }, D = null, busy = false, draft = null, toastTimer;
let R = null;   // 행사표에서 고치는 중인 팀: { id, d }
let C = null;   // 인원표에서 고치는 중인 칸: { item, date, vals }
let F = null, Q = { state: 'idle' }, qSeq = 0, qTimer;   // F: 새 예약·수정 입력값, Q: 계산 결과

const cur = () => D?.bookings.find(b => b.booking_id === S.sel);
const newDraft = () => ({ kind: 'in', date: D.today, amount: '', memo: '', requestId: crypto.randomUUID(), adj: '', adjNote: '', adjOpen: false, cancelOpen: false, reason: '' });

function state(b) {
  if (b.booking_status === '예약취소') return b.paid > 0 ? `<span class="warn">돌려줄지 확인할 돈 ${won(b.paid)}</span>` : '<span class="mute">취소</span>';
  if (b.balance < 0) return `<span class="warn">${won(-b.balance)} 더 받음</span>`;
  if (b.balance === 0) return '<span class="mute">입금 완료</span>';
  if (b.booking_status === '출발완료') return '<span class="warn">미입금</span>';
  if (b.overdue) return `<span class="warn">${gap(D.today, b.balance_due_date)}일 지남</span>`;
  if (b.deposit_short) return '예약금 대기';
  const n = gap(b.balance_due_date, D.today);
  return n === 0 ? '<b>오늘까지</b>' : n > 0 ? `${n}일 남음` : '기한 지남';
}

const hay = b => [b.customer_name, b.product_title, b.booking_no, b.partner_name, ...b.ppl.map(p => p.name || '')].join(' ').toLowerCase();

function list() {
  const late = D.bookings.filter(b => b.overdue);
  $('#sum').innerHTML = late.length ? `<span class="warn">잔금 기한이 지난 팀 ${late.length}곳, 받을 돈 ${won(late.reduce((s, b) => s + b.balance, 0))}</span>` : '잔금 기한이 지난 팀이 없습니다.';
  $('#filters').innerHTML = FILTERS.map(([k, n, f]) => `<button data-f="${k}" aria-pressed="${S.filter === k}"><span>${n}</span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg><b>${D.bookings.filter(f).length}<i>팀</i></b></button>`).join('');
  const f = FILTERS.find(x => x[0] === S.filter)[2], q = S.q.trim().toLowerCase();
  const rows = D.bookings.filter(b => f(b) && (!q || hay(b).includes(q)));
  document.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === S.view));
  document.body.dataset.view = S.view; $('#eye').textContent = VIEWS[S.view][0]; $('h1').textContent = VIEWS[S.view][1];
  $('#filters').hidden = ['move', 'goods'].includes(S.view); $('#q').hidden = S.view === 'move'; $('#q').placeholder = S.view === 'goods' ? '상품, 지역 찾기' : S.view === 'settle' ? '팀, 거래처, 내용 찾기' : '팀, 상품, 예약번호 찾기';
  if (S.view === 'goods') return GV.view(); if (S.view === 'settle') return SV.view();
  if (S.view === 'move') return board();
  if (S.view === 'plan') return plan(rows);
  if (S.view === 'sheet') return sheet(rows);
  $('#list').innerHTML = rows.length ? `<table><thead><tr><th>팀</th><th>상태</th><th>출발일</th><th class="x">상품</th><th class="n">인원</th><th class="n x">판매 총액</th><th class="n x">받은 돈</th><th class="n">남은 금액</th><th>잔금 기한</th><th>입금 상태</th></tr></thead><tbody>${rows.map(b => `<tr class="${b.booking_id === S.sel ? 'on' : ''}">
    <td data-l="팀"><button class="lk" data-b="${b.booking_id}">${esc(b.customer_name)}</button></td><td data-l="상태">${esc(b.booking_status)}</td><td data-l="출발일">${day(b.departure_date)}</td><td class="x" data-l="상품">${esc(b.product_title)}</td><td class="n" data-l="인원">${b.people}명</td>
    <td class="n x" data-l="판매 총액">${won(b.total)}</td><td class="n x" data-l="받은 돈">${won(b.paid)}</td><td class="n" data-l="남은 금액"><b>${won(Math.max(0, b.balance))}</b></td><td data-l="잔금 기한">${b.booking_status === '예약취소' ? '-' : day(b.balance_due_date)}</td><td data-l="입금 상태">${state(b)}</td></tr>`).join('')}</tbody></table>`
    : `<div class="note"><p>조건에 맞는 예약이 없습니다.</p><button data-f="all" data-clear>전체 보기</button></div>`;
}

const plus = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
const monday = s => plus(s, -((new Date(s + 'T00:00Z').getUTCDay() + 6) % 7));
const moveOf = (b, k, d = 0, saved = b.moves) => saved.find(m => m.kind === k && m.day_no === d) || {};
const selfRide = (b, m) => m.self_transport ?? b.region === 'domestic';
// 현지 첫날과 마지막 날. 도착 항공편이 있으면 그 도착 날짜가 첫날이다.
function span(b, saved = b.moves) {
  const m = moveOf(b, '픽업', 0, saved), first = !selfRide(b, m) && m.flight_at ? m.flight_at.slice(0, 10) : b.departure_date;
  return { first, last: plus(first, b.nights ?? 0) };
}
const back = b => span(b).last;
const placeOf = b => D.products.find(p => p.id === b.product_uid)?.place || b.destination;   // 예약마다 다르게 적힌 지역 이름 대신 상품의 지역을 쓴다
const dayPlan = (b, i) => { const a = D.products.find(p => p.id === b.product_uid)?.days || [], n = b.nights ?? 0; return a[i === 0 ? 0 : i === n ? a.length - 1 : Math.min(i, Math.max(a.length - 2, 0))] || null; };
const weekend = d => [0, 6].includes(new Date(d + 'T00:00Z').getUTCDay());
function roundPart(b, i, date) {
  const m = moveOf(b, '골프장', i); if (m.round_part) return m.round_part;
  if (m.start_time) return m.start_time < '10:00' ? '오전' : '오후';
  if (b.tee_hour) return b.tee_hour < 12 ? '오전' : '오후';
  if (i === 0 && !selfRide(b, moveOf(b, '픽업'))) return '미정';
  return (weekend(date) ? D.settings.golf_go_weekend : D.settings.golf_go_weekday) < '10:00' ? '오전' : '오후';
}

// 날짜별 인원표. 예약과 상품 일정에서 세기만 하고 따로 저장하지 않는다.
const COUNTS = [['in', '체크인', 'c-in'], ['stay', '체류', 'c-stay'], ['out', '체크아웃', 'c-out'], ['am', '오전 라운딩', 'c-am gap'], ['pm', '오후 라운딩', 'c-pm'], ['tbd', '라운딩 시간 미정', 'c-tbd'], ['guest', '현지부킹 게스트', 'c-guest gap'], ['tour', '외부 관광', 'c-tour'], ['ext', '외부라운딩', 'c-ext'], ['b', '조식', 'c-meal gap'], ['l', '중식', 'c-meal'], ['d', '석식', 'c-meal']];
function countsOf(b, date) {
  const { first } = span(b), n = b.nights ?? 0, i = gap(date, first), r = new Set(); if (i < 0 || i > n) return r;
  const t = dayPlan(b, i), part = t?.k === '라운드' ? roundPart(b, i, date) : null;
  if (n > 0) { if (i === 0) r.add('in'); if (i === n) r.add('out'); else r.add('stay'); }
  if (part === '오전' || part === '종일') r.add('am'); if (part === '오후' || part === '종일') r.add('pm'); if (part === '미정') r.add('tbd');
  if (t?.k === '관광') r.add('tour'); if (t?.k === '외부라운드') r.add('ext'); if (t?.k === '라운드') r.add('golf');
  if (t?.m?.[0]) r.add('b'); if (t?.m?.[1] && part !== '오후') r.add('l'); if (t?.m?.[2]) r.add('d');
  return r;
}
const dayNo = (b, date) => { const i = gap(date, span(b).first); return i < 0 || i > (b.nights ?? 0) ? null : i; };
const editOf = (b, i, k) => b.heads.find(h => h.day === i && h.item === k);
function headOf(b, date, k) {
  const i = dayNo(b, date); if (i === null) return { auto: 0, n: 0 };
  // 외부라운딩과 관광은 행사표에 적은 날짜가 기준이고, 외부 골프장으로 간 인원은 오전, 오후 라운딩과 중식에서 뺀다.
  const e = editOf(b, i, k), has = countsOf(b, date), out = has.has('golf') && ['am', 'pm', 'tbd', 'l'].includes(k) ? headOf(b, date, 'ext').n : 0, o = k === 'ext' || k === 'tour' ? b.outs.find(x => x.day === i && x.kind === (k === 'ext' ? '외부라운딩' : '관광')) : null;
  if (k === 'd' && i === 0 && b.ops?.first_dinner != null) has[b.ops.first_dinner ? 'add' : 'delete']('d');
  const auto = o ? Math.min(b.people, o.people ?? b.people) : has.has(k) && !(k === 'tbd' && (editOf(b, i, 'am') || editOf(b, i, 'pm'))) ? Math.max(0, b.people - out) : 0;
  return { auto, n: e ? e.people : auto, edited: !!e };
}
const counted = () => { const q = S.q.trim().toLowerCase(); return D.bookings.filter(b => (['예약확정', '출발완료'].includes(b.booking_status) || (S.wait && b.booking_status === '예약대기')) && (!S.area || placeOf(b) === S.area) && (!q || hay(b).includes(q))); };
const guestsOn = (d, place) => D.guests.filter(g => g.date === d && (!place || g.place === place)).reduce((s, g) => s + g.people, 0);
function countRows(list, days) {
  const cells = days.map(d => list.filter(b => dayNo(b, d) !== null));
  return COUNTS.map(([k, name, cls]) => {
    if (k === 'guest') return `<div class="gr cn ${cls}" data-c="${k}"><span class="gn">${name}</span><div class="gt">${days.map(d => { const n = guestsOn(d, S.area); return `<button class="ce ${n ? '' : 'z'} ${C?.item === k && C.date === d ? 'at' : ''}" data-ce="${k}" data-d="${d}" aria-label="${day(d)} ${name} ${n}명">${n}</button>`; }).join('')}</div></div>`;
    const row = cells.map((c, x) => c.map(b => [b, headOf(b, days[x], k)])), sum = t => t.reduce((s, y) => s + y[1].n, 0); if (k === 'tbd' && !row.some(sum)) return '';
    return `<div class="gr cn ${cls}" data-c="${k}"><span class="gn">${name}</span><div class="gt">${row.map((t, x) => { const n = sum(t), ed = t.some(y => y[1].edited), who = t.filter(y => y[1].n).map(y => `${y[0].customer_name} ${y[1].n}명`).join(', '); return t.length ? `<button class="ce ${n ? '' : 'z'} ${ed ? 'ed' : ''} ${C?.item === k && C.date === days[x] ? 'at' : ''}" data-ce="${k}" data-d="${days[x]}" title="${esc(who)}${ed ? ' (직접 고침)' : ''}" aria-label="${day(days[x])} ${name} ${n}명${ed ? ', 직접 고침' : ''}">${n}</button>` : '<i>0</i>'; }).join('')}</div></div>`;
  }).join('');
}

// 일정: 팀마다 한 줄, 월요일부터 6주. 취소한 예약은 뺀다.
function plan(rows) {
  const from = S.from ??= monday(D.today), to = plus(from, DAYS - 1), at = d => gap(d, from), x = $('.gs')?.scrollLeft || 0;
  const areas = [...new Set(D.bookings.filter(b => b.booking_status !== '예약취소').map(placeOf).concat(D.guests.map(g => g.place)).filter(Boolean))].sort(); if (!areas.includes(S.area)) S.area = '';
  const inArea = b => !S.area || placeOf(b) === S.area;
  const live = rows.filter(b => b.booking_status !== '예약취소' && inArea(b)), dueIn = b => b.balance > 0 && b.booking_status !== '출발완료' && b.balance_due_date >= from && b.balance_due_date <= to;
  const show = live.filter(b => (b.departure_date <= to && back(b) >= from) || dueIn(b)).sort((a, b) => a.departure_date.localeCompare(b.departure_date) || a.booking_id - b.booking_id);
  const days = Array.from({ length: DAYS }, (_, i) => plus(from, i)), now = at(D.today), line = now >= 0 && now < DAYS ? `<i class="now" style="grid-column:${now + 1}"></i>` : '';
  const heads = days.map((d, i) => { const n = +d.slice(8); return `<span class="${i === now ? 'td' : i % 7 === 5 ? 'sat' : i % 7 === 6 ? 'sun' : ''}"><b>${i === 0 || n === 1 ? +d.slice(5, 7) + '월' : ''}</b>${n}<small>${'월화수목금토일'[i % 7]}</small></span>`; }).join('');
  const bar = b => {
    const a = at(b.departure_date), z = at(back(b)); if (z < 0 || a >= DAYS) return '';
    const kind = { 예약대기: 'wait', 출발완료: 'done' }[b.booking_status] || 'ok', term = b.nights == null ? '박수 미정' : `${b.nights}박`;
    return `<button class="bar ${kind} ${a < 0 ? 'cl' : ''} ${z >= DAYS ? 'cr' : ''}" style="grid-column:${Math.max(a, 0) + 1}/${Math.min(z, DAYS - 1) + 2}" data-b="${b.booking_id}" title="${esc(b.product_title)}" aria-label="${esc(b.customer_name)}, ${day(b.departure_date)}부터 ${day(back(b))}까지, ${term}, ${b.people}명, ${esc(b.booking_status)}">${b.people}명${b.nights > 1 ? ' ' + esc(b.destination || '') : ''}</button>`;
  };
  const due = b => dueIn(b) ? `<i class="due1 ${b.overdue ? 'late' : ''}" style="grid-column:${at(b.balance_due_date) + 1}" title="잔금 기한 ${day(b.balance_due_date)}, ${won(b.balance)}">잔</i>` : '';
  const next = live.filter(b => b.departure_date > to).map(b => b.departure_date).sort()[0];
  $('#list').innerHTML = `<div class="gh"><strong>${day(from)} ~ ${day(to)}</strong><div class="hb"><button data-go="-28">이전 4주</button><button data-go="0">이번 주</button><button data-go="28">다음 4주</button></div></div>
    <p class="key"><span class="k ok"></span>확정 <span class="k wait"></span>예약대기 <span class="k done"></span>출발완료 <i class="due1">잔</i>잔금 기한 <i class="due1 late">잔</i>기한 지남</p>
    <div class="pick"><label>지역 <select id="area"><option value="">전체</option>${areas.map(a => opt(a, a, S.area)).join('')}</select></label><label class="ck"><input type="checkbox" id="wait" ${S.wait ? 'checked' : ''}>인원에 예약대기도 더하기</label></div>
    <div class="gs" tabindex="0" role="region" aria-label="일정표"><div class="g"><div class="gr hd"><span class="gn">날짜별 인원</span><div class="gt">${heads}</div></div>${countRows(counted(), days)}${show.length ? '<div class="gr sep"><span class="gn">팀별 일정</span><div class="gt"></div></div>' : ''}
    ${show.map(b => `<div class="gr ${b.booking_id === S.sel ? 'on' : ''}"><span class="gn"><button class="lk" data-b="${b.booking_id}">${esc(b.customer_name)}</button>${b.overdue ? `<i class="due1 late" title="잔금 기한 ${day(b.balance_due_date)}">잔</i>` : ''}</span><div class="gt">${line}${bar(b)}${due(b)}</div></div>`).join('')}</div></div>${show.length ? '' : `<div class="note" style="margin-top:12px"><p>이 기간에 조건에 맞는 일정이 없습니다.</p>${next ? `<button data-jump="${next}">다음 출발로 가기, ${day(next)}</button>` : ''}</div>`}<p class="mute" style="margin-top:10px">인원은 ${S.wait ? '확정, 출발완료, 예약대기' : '확정과 출발완료'} 팀만 셉니다. 체류는 그날 밤 자는 인원이라 체크아웃하는 날은 빠집니다. 식사는 상품 일정에 포함된 끼니만 세고, 오후에 라운딩하는 날은 중식을 빼고 셉니다. 외부라운딩 인원은 오전·오후 라운딩과 중식에서 뺍니다. 현지부킹 게스트, 외부 관광, 외부라운딩은 숫자를 눌러 적어 주세요. 다른 숫자도 누르면 팀별로 바로 고칠 수 있고, 고친 칸에는 밑줄이 생깁니다.</p>`;
  if ($('.gs')) $('.gs').scrollLeft = x;
}

// 행사표: 팀마다 한 줄, 펼치면 참가자 명단. 계산할 수 있는 칸은 저장하지 않는다.
const SETTLE = ['입금 대기중', '일부 입금', '입금 완료'], SUGGEST = { transfer_type: ['4인이상-50$', '2인이하(편도)-50$', '일비포함'], room_type: ['기본(일비포함)', '싱글룸추가(1박)_30$'], manager: ['골프트렌드'] };
const opsOf = b => ({ order_sent: false, invoice_received: false, settle_status: SETTLE[0], ...b.ops });
const autoDinner = b => !!dayPlan(b, 0)?.m?.[2];
// 종료일: 밤 8시 이후 이륙하면 다음 날 한국 도착으로 본다. 다르면 직접 적는다.
function autoEnd(b) {
  const { last } = span(b), m = moveOf(b, '샌딩'); if (selfRide(b, m) || !m.flight_at) return last;
  const d = m.flight_at.slice(0, 10), t = b.region === 'overseas' && m.flight_at.slice(11, 16) >= '20:00' ? plus(d, 1) : d; return t > last ? t : last;
}
const endOf = b => b.ops?.end_date || autoEnd(b);
const outings = (b, kind) => { const { first } = span(b), k = kind === '관광' ? 'tour' : 'ext', r = []; for (let i = 0; i <= (b.nights ?? 0); i++) { const n = headOf(b, plus(first, i), k).n; if (n) r.push({ day: i, kind, date: plus(first, i), name: b.outs.find(o => o.day === i && o.kind === kind)?.name || '', people: n }); } return r; };
const airline = no => (/^([A-Z][A-Z0-9]|[0-9][A-Z])(?=[\s-]*\d{1,4}$)/i.exec(no || '') || /^[A-Z]+/i.exec(no || '') || ['-'])[0].toUpperCase();
const TG = { order_sent: [false, true], invoice_received: [false, true], transfer_paid: [null, 'X', 'O', '비포'], first_caddie: [null, true, false], tour_paid: [null, 'X', 'O'] };
const tgVal = (b, k) => k === 'first_dinner' ? b.ops?.first_dinner ?? autoDinner(b) : opsOf(b)[k] ?? null;
const tgNext = (b, k) => { const v = tgVal(b, k); if (k === 'first_dinner') return !v === autoDinner(b) ? null : !v; return TG[k][(TG[k].indexOf(v) + 1) % TG[k].length]; };
const ox = v => v === true || v === 'O' ? '<b class="yes">O</b>' : v === false || v === 'X' ? '<b class="no">X</b>' : esc(v || '-');
const wd = d => `<span class="${['sun', '', '', '', '', '', 'sat'][new Date(d + 'T00:00Z').getUTCDay()]}">${day(d)}</span>`;
const dd = b => { const n = gap(b.departure_date, D.today); return n > 0 ? 'D-' + n : n ? 'D+' + -n : 'D-Day'; };

const exNames = (b, k) => b.extras.filter(x => x.kind === k).map(x => x.name).join(', ');
const exKrw = x => Math.round(x.amount * x.fx * (Number(x.qty) || 0));
// 이 예약에 붙일 수 있는 추가 요금: 상품과 같은 지역이거나 지역을 비운 것
const exList = b => D.prices.filter(p => !p.place || p.place === placeOf(b));
const exNew = (p, b, n) => ({ id: crypto.randomUUID(), price: p.id, kind: p.kind, name: p.name, unit: p.unit, amount: p.amount, currency: p.currency, fx: p.currency === 'KRW' ? 1 : D.fx.find(f => f.currency === p.currency)?.rate || 0, qty: String(n ?? extraQty(p.unit, b)), pay: '잔금' });
function exSum() {
  const s = k => R.d.ext.filter(x => x.pay === k).reduce((t, x) => t + exKrw(x), 0); R.d.ext.forEach((x, i) => { $(`#exk${i}`).textContent = `${money(x.amount, x.currency)} × ${Number(x.qty) || 0} = ${won(exKrw(x))}`; });
  $('#exs').innerHTML = R.d.ext.length ? `잔금에 더할 금액 <b>${won(s('잔금'))}</b>${s('현지') ? `, 현지에서 받을 금액 <b>${won(s('현지'))}</b>` : ''}` : '';
}

// [묶음, 이름, 내용, 누르면 고칠 칸, 정렬]
const COLS = (() => {
  const o = opsOf, tg = (g, t, k) => [g, t, b => ox(tgVal(b, k)), '*' + k], air = (b, k) => { const m = moveOf(b, k); return selfRide(b, m) ? [null, '개별이동', '-'] : [m, m.flight_no ? esc(m.flight_no) : '<span class="warn">미정</span>', m.flight_at ? hm(m.flight_at.slice(0, 16), k === '픽업' ? span(b).first : span(b).last) : '<span class="warn">미정</span>']; };
  const outs = (b, k) => outings(b, k).map(x => `<span class="tag ${k === '관광' ? 'tr' : 'ex'}" title="${day(x.date)}, ${x.people}명">${esc(x.name || '이름 미정')} <small>${+x.date.slice(5, 7)}/${+x.date.slice(8)}</small></span>`).join(' ') || '-';
  return [
    tg('', '수배서<small>보냄</small>', 'order_sent'), tg('', '인보이스<small>받음</small>', 'invoice_received'), ['', '정산여부<small>행사비</small>', b => `<span class="tag s${SETTLE.indexOf(o(b).settle_status)}">${o(b).settle_status}</span>`, 'settle_status'],
    ['', 'D-Day', dd], ['', '출발일', b => wd(b.departure_date)], ['', '호텔<small>체크아웃</small>', b => b.nights ? wd(span(b).last) : '-'], ['', '종료일', b => wd(endOf(b)), 'end_date'], ['', '박수', b => `${b.nights ?? 0}박`], ['', '총 인원<small>박수</small>', b => `${(b.nights ?? 0) * b.people}박`],
    'P',
    ['', '팀수', b => `${Math.ceil(b.people / (o(b).unit_size || 2))}B`, 'unit_size'], ['', '인원', b => `${o(b).unit_size || 2}인`, 'unit_size'], ['', '총 인원', b => `<b>${b.people}인</b>`],
    ['항공사 코드', 'IN', b => esc(airline(air(b, '픽업')[0]?.flight_no)), '>in'], ['항공사 코드', 'OUT', b => esc(airline(air(b, '샌딩')[0]?.flight_no)), '>out'],
    ['샌딩/픽업', '종류', b => esc(o(b).transfer_type || exNames(b, '샌딩/픽업') || '-'), 'transfer_type'], tg('샌딩/픽업', '정산', 'transfer_paid'), ['숙박', '종류', b => esc(o(b).room_type || exNames(b, '숙박') || '-'), 'room_type'],
    tg('1일차', '석식', 'first_dinner'), tg('1일차', '캐디', 'first_caddie'), ['관광', '종류', b => outs(b, '관광'), 'outs'], tg('관광', '정산', 'tour_paid'),
    ['외부라운딩', '라운딩', b => outs(b, '외부라운딩'), 'outs'], ['외부라운딩', '횟수', b => { const n = outings(b, '외부라운딩').length; return n ? n + '회' : '-'; }],
    ['담당', '담당사', b => esc(o(b).manager || '골프트렌드'), 'manager'], ['담당', '에이전시', b => esc(b.partner_name || '-'), 'partner'],
    ['항공 IN', '편명', b => air(b, '픽업')[1], '>in'], ['항공 IN', '랜딩시간', b => air(b, '픽업')[2], '>in'], ['항공 OUT', '편명', b => air(b, '샌딩')[1], '>out'], ['항공 OUT', '이륙시간', b => air(b, '샌딩')[2], '>out'],
    ['', '주요/특이 사항', b => `<span class="memo">${esc(b.memo || '-')}</span>`, 'memo']];
})();
const PCOL = ['성별', '이름', '객실 No.', 'Passport'], passOf = b => D.pass?.[b.booking_id] || { n: 0, rows: [] }, passRow = (b, n) => passOf(b).rows.find(r => r.seq === n), maskPass = r => r?.tail ? '•••' + esc(r.tail) : r?.gone ? '<span class="mute">지움</span>' : '-';
const person = (b, n) => b.ppl.find(p => p.seq === n) || {}, partySize = b => Math.max(b.people, ...b.ppl.map(p => p.seq), ...passOf(b).rows.filter(r => r.tail).map(r => r.seq)), named = b => b.ppl.filter(p => p.name).length;
const pcells = (b, n) => { const p = person(b, n), x = (v, c) => `<td><button class="cb" data-r="${b.booking_id}" data-k="p${n}-${c}" aria-label="${esc(b.customer_name)} ${n}번 ${{ gender: '성별', name: '이름', room_no: '객실', passport_no: '여권' }[c]} 고치기">${v}</button></td>`; return x(p.gender ? `<b class="g${p.gender}">${p.gender}</b>` : '-', 'gender') + x(p.name ? esc(p.name) : '<span class="mute">미정</span>', 'name') + x(esc(p.room_no || '-'), 'room_no') + x(maskPass(passRow(b, n)), 'passport_no'); };

function sheet(rows) {
  const box = $('.shs'), x = box?.scrollLeft || 0, live = rows.filter(b => b.booking_status !== '예약취소' && (S.past || endOf(b) >= D.today)).sort((a, b) => a.departure_date.localeCompare(b.departure_date) || a.booking_id - b.booking_id);
  const at = COLS.indexOf('P'), flat = COLS.flatMap(c => c === 'P' ? PCOL.map(t => ['', t]) : [c]), wide = flat.length + 3; let h1 = '', h2 = '';
  for (let i = 0; i < flat.length;) { const g = flat[i][0]; let n = 1; if (g) { while (flat[i + n]?.[0] === g) n++; h1 += `<th colspan="${n}">${g}</th>`; for (let j = 0; j < n; j++) h2 += `<th>${flat[i + j][1]}</th>`; } else h1 += `<th rowspan="2">${flat[i][1]}</th>`; i += n; }
  const cell = (b, c) => { const v = c[2](b), k = c[3], t = `${b.customer_name} ${c[0]} ${c[1]}`.replace(/<[^>]*>/g, ' '); return `<td>${!k ? v : k[0] === '*' ? `<button class="cb" data-tg="${k.slice(1)}" data-id="${b.booking_id}" aria-label="${esc(t)} 바꾸기, 지금 ${v.replace(/<[^>]*>/g, '')}">${v}</button>` : k[0] === '>' ? `<button class="cb" data-fl="${k.slice(1)}" data-id="${b.booking_id}">${v}</button>` : `<button class="cb" data-r="${b.booking_id}" data-k="${k}">${v}</button>`}</td>`; };
  let no = 0, month = ''; const body = live.map(b => {
    const m = b.departure_date.slice(0, 7), size = partySize(b), open = S.open.includes(b.booking_id), sel = R?.id === b.booking_id || S.sel === b.booking_id ? 'on' : ''; let h = '';
    if (m !== month) { month = m; const t = live.filter(y => y.departure_date.startsWith(m)); h = `<tr class="mo"><td colspan="${wide}"><div><b>${m.slice(0, 4)}년 ${+m.slice(5)}월</b><span>${t.length}팀 ${t.reduce((s, y) => s + y.people, 0)}명</span><input data-mn="${m}" maxlength="200" aria-label="${+m.slice(5)}월 메모" placeholder="공휴일, 라마단 기간 등 메모" value="${esc(D.notes[m] || '')}"></div></td></tr>`; }
    const start = no; no += size;
    return h + `<tr class="tm ${sel}"><td class="no1st">${start + 1}</td><th scope="row"><div><button class="xp" data-open="${b.booking_id}" aria-expanded="${open}" aria-label="${esc(b.customer_name)} 명단 ${open ? '접기' : '펼치기'}">${open ? '−' : '+'}</button><span><button class="lk" data-r="${b.booking_id}" data-k="">${esc(b.customer_name)}</button><small class="mute">${b.booking_status === '예약확정' ? '' : esc(b.booking_status) + ', '}명단 ${named(b)}/${b.people}</small></span></div></th><td>1</td>${COLS.map(c => c === 'P' ? pcells(b, 1) : cell(b, c)).join('')}</tr>`
      + (open ? Array.from({ length: size - 1 }, (_, i) => `<tr class="pr"><td class="no1st">${start + i + 2}</td><th></th><td>${i + 2}</td><td colspan="${at}"></td>${pcells(b, i + 2)}<td colspan="${COLS.length - at - 1}"></td></tr>`).join('') : '');
  }).join('');
  const all = live.length && live.every(b => S.open.includes(b.booking_id));
  $('#list').innerHTML = `<div class="pick"><button data-openall ${live.length ? '' : 'disabled'}>${all ? '명단 모두 접기' : '명단 모두 펼치기'}</button><label class="ck"><input type="checkbox" id="past" ${S.past ? 'checked' : ''}>끝난 팀도 보기</label></div>
    ${live.length ? `<div class="shs" tabindex="0" role="region" aria-label="행사표"><table class="sh"><thead><tr><th class="no1st" rowspan="2">Total<small>No</small></th><th class="tn" rowspan="2">팀</th><th rowspan="2">Group<small>No</small></th>${h1}</tr><tr>${h2}</tr></thead><tbody>${body}</tbody></table></div>` : `<div class="note"><p>조건에 맞는 팀이 없습니다.</p><button data-f="all" data-clear>전체 보기</button></div>`}
    <p class="mute" style="margin-top:10px">O와 X는 누르면 바로 바뀝니다. 다른 칸은 누르면 오른쪽에서 고칩니다. 체크아웃, 종료일, 인원 박수, 팀수, 항공사 코드, 횟수는 자동으로 계산합니다.</p>`;
  if ($('.shs')) $('.shs').scrollLeft = x;
}

const NK = ['gender', 'name', 'room_no'], PK = [...NK, 'passport_no'];
const sheetVals = b => { const o = opsOf(b), s = v => v == null ? '' : String(v); return { v: { ...Object.fromEntries(['order_sent', 'invoice_received', 'settle_status', 'end_date', 'unit_size', 'transfer_type', 'transfer_paid', 'room_type', 'first_dinner', 'first_caddie', 'tour_paid', 'manager'].map(k => [k, s(o[k])])), partner: b.partner_name || '', memo: b.memo || '' },
  outs: ['외부라운딩', '관광'].flatMap(k => outings(b, k)).sort((a, c) => a.day - c.day).map(x => ({ day: x.day, kind: x.kind, name: x.name, people: x.people === b.people ? '' : String(x.people) })), ppl: Array.from({ length: partySize(b) }, (_, i) => ({ ...Object.fromEntries(PK.map(k => [k, person(b, i + 1)[k] || ''])), passport_no: null, on: passRow(b, i + 1)?.on || '' })), ext: b.extras.map(x => ({ ...x, qty: String(x.qty) })) }; };
function sheetForm() {
  const b = D.bookings.find(x => x.booking_id === R.id); if (!b) { R = null; panel(); return; } R.d ??= sheetVals(b); const { v, outs, ppl, ext } = R.d, can = exList(b), { first } = span(b), used = k => [...new Set([...(SUGGEST[k] || []), ...D.bookings.map(x => k === 'partner' ? x.partner_name : x.ops?.[k]), ...(k === 'partner' ? D.partners : [])].filter(Boolean))];
  const sel = (k, t, o) => `<label>${t}<select id="r-${k}" data-rk="${k}">${o.map(([a, n]) => opt(a, n, v[k])).join('')}</select></label>`, txt = (k, t, a = '') => `<label ${a}>${t}<input id="r-${k}" data-rk="${k}" list="l-${k}" maxlength="60" autocomplete="off" value="${esc(v[k])}"><datalist id="l-${k}">${used(k).map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`, yn = [['false', 'X'], ['true', 'O']], paid = [['', '-'], ['X', 'X (미정산)'], ['O', 'O (정산)']];
  $('#panel').innerHTML = `<div class="ph"><div><strong>${esc(b.customer_name)}</strong><span class="mute">${day(b.departure_date)} 출발, ${b.nights ?? 0}박, ${b.people}명</span></div><button data-close>닫기</button></div>
  <div class="acts"><button data-b="${b.booking_id}">예약 상세와 입금</button><button data-fl="in" data-id="${b.booking_id}">항공편과 배차</button></div>
  <form id="fr" novalidate><h2 class="w">진행</h2>${sel('order_sent', '수배서 보냄', yn)}${sel('invoice_received', '인보이스 받음', yn)}${sel('settle_status', '정산여부 (행사비)', SETTLE.map(x => [x, x]))}<label>종료일 (한국 도착)<input id="r-end_date" data-rk="end_date" type="date" value="${esc(v.end_date)}"><small>비우면 ${day(autoEnd(b))}</small></label>
    <h2 class="w">숙박과 이동</h2>${txt('transfer_type', '샌딩/픽업 종류')}${sel('transfer_paid', '샌딩/픽업 정산', [...paid, ['비포', '비포 (일비 포함)']])}${txt('room_type', '숙박 종류', 'class="w"')}${sel('first_dinner', '1일차 석식', [['', `자동 (${autoDinner(b) ? 'O' : 'X'})`], ['true', 'O'], ['false', 'X']])}${sel('first_caddie', '1일차 캐디', [['', '-'], ['true', 'O'], ['false', 'X']])}${sel('unit_size', '한 팀(B) 인원', [['', '2인 (기본)'], ['1', '1인'], ['3', '3인'], ['4', '4인']])}
    <h2 class="w" id="r-outs" tabindex="-1">외부라운딩과 관광</h2>${outs.map((o, i) => `<div class="w ou"><select data-ou="${i}.day" aria-label="날짜">${Array.from({ length: (b.nights ?? 0) + 1 }, (_, n) => opt(n, day(plus(first, n)), o.day)).join('')}</select><select data-ou="${i}.kind" aria-label="구분">${['외부라운딩', '관광'].map(k => opt(k, k, o.kind)).join('')}</select><button type="button" data-oudel="${i}" aria-label="이 줄 빼기">빼기</button><input data-ou="${i}.name" maxlength="80" aria-label="골프장이나 관광 이름" placeholder="${o.kind === '관광' ? '관광 이름, 요금' : '골프장 이름'}" list="exo-${o.kind === '관광' ? 't' : 'e'}" value="${esc(o.name)}"><input data-ou="${i}.people" inputmode="numeric" maxlength="3" aria-label="인원" placeholder="전원" value="${esc(o.people)}"></div>`).join('')}
    <button type="button" class="w" data-ouadd>외부라운딩이나 관광 더하기</button>${sel('tour_paid', '관광 정산', paid)}<small class="w mute">여기 적은 날짜와 인원이 일정 화면의 인원표에 들어갑니다. 추가 요금표에 있는 이름을 고르면 요금도 아래에 붙습니다.</small>${[['t', '관광'], ['e', '외부라운딩']].map(([i, k]) => `<datalist id="exo-${i}">${can.filter(p => p.kind === k).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>`).join('')}
    <h2 class="w" id="r-ext" tabindex="-1">추가 요금</h2>${ext.map((x, i) => `<div class="w er"><b>${esc(x.name)}</b><button type="button" data-exdel="${i}" aria-label="${esc(x.name)} 빼기">빼기</button><label>수량 (${esc(x.unit)})<input id="exq${i}" data-ex="${i}.qty" inputmode="numeric" maxlength="4" value="${esc(x.qty)}"></label><label>받는 방법<select id="exp${i}" data-ex="${i}.pay">${opt('잔금', '잔금에 더하기', x.pay)}${opt('현지', '현지에서 받기', x.pay)}</select></label><small class="mute" id="exk${i}"></small></div>`).join('')}
    <label class="w">추가 요금 고르기<select id="exadd">${opt('', can.length ? '고르면 이 위에 붙습니다' : '상품·요금 화면에서 먼저 등록하세요', '')}${EXTRA.map(k => { const l = can.filter(p => p.kind === k); return l.length ? `<optgroup label="${k}">${l.map(p => opt(p.id, `${p.name}, ${p.unit} ${money(p.amount, p.currency)}`, '')).join('')}</optgroup>` : ''; }).join('')}</select></label><p class="w" id="exs" aria-live="polite"></p>
    <h2 class="w">담당</h2>${txt('manager', '담당사 (비우면 골프트렌드)')}${txt('partner', '에이전시')}<label class="w">주요/특이 사항<textarea id="r-memo" data-rk="memo" rows="3" maxlength="500">${esc(v.memo)}</textarea></label>
    <h2 class="w">명단 ${b.people}명</h2><small class="w mute">엑셀이나 구글 시트에서 성별, 이름, 객실, 여권 순서로 복사해 이름 칸에 붙여 넣으면 여러 명이 한 번에 들어갑니다. <b class="warn">${globalThis.TGT_LIVE ? '여권번호는 고친 개인정보처리방침이 시행된 뒤부터 넣으세요.' : '지금은 연습용이므로 실제 고객 이름과 여권번호는 넣지 마세요.'}</b></small>
    <div class="w pl"><span></span><span>성별</span><span>이름</span><span>객실</span>${ppl.map((p, i) => `<span class="${i >= b.people ? 'warn' : ''}">${i + 1}</span><select id="r-p${i + 1}-gender" data-p="${i}.gender" aria-label="${i + 1}번 성별">${opt('', '-', p.gender)}${opt('M', 'M', p.gender)}${opt('F', 'F', p.gender)}</select>${[['name', '이름', 60], ['room_no', '객실', 20]].map(([k, t, n]) => `<input id="r-p${i + 1}-${k}" data-p="${i}.${k}" maxlength="${n}" autocomplete="off" aria-label="${i + 1}번 ${t}" value="${esc(p[k])}">`).join('')}`).join('')}</div>
    ${passForm(b)}
    <div class="w sv"><button class="go" ${busy ? 'disabled' : ''}>행사 정보와 명단 저장</button></div></form>`; exSum();
}
// 여권번호 칸. p.passport_no가 null이면 저장된 번호를 그대로 두고, 빈 글자면 지운다. R.seen은 '번호 보기'로 잠깐 받은 전체 번호.
const noPass = b => b.region === 'domestic' && !passOf(b).rows.length, passNote = (p, r) => p.passport_no && !p.on ? '<span class="warn">동의받은 날을 먼저 적어 주세요.</span>' : r?.tail && (!p.on || p.passport_no === '') ? '<span class="warn">저장하면 이 번호를 지웁니다.</span>' : r?.gone && !p.passport_no ? `${day(r.gone)}에 지웠습니다.` : '';
function passForm(b) {
  const a = passOf(b), head = '<h2 class="w" id="r-pass" tabindex="-1">여권번호</h2>'; if (noPass(b)) return head + '<p class="w mute">국내 여행은 여권번호를 받지 않습니다.</p>';
  return `${head}<p class="w mute"><small>암호화해서 저장하고 뒤 세 자리만 보여 줍니다. ${a.hold ? '정산 화면에서 지우기를 미뤄 두었습니다.' : a.shut ? '정산을 마감했거나 보관 기간이 지나 새로 넣을 수 없습니다.' : `정산을 마감하면 지우고, 늦어도 ${day(a.due)}에 자동으로 지웁니다.`} 여권 사진은 여기에 올리지 않습니다.</small></p>
    <div class="w pa"><button type="button" data-pshow ${a.n ? '' : 'disabled'}>${R.seen ? '번호 가리기' : `번호 보기${a.n ? ` (${a.n}명)` : ''}`}</button><button type="button" data-plog aria-expanded="${!!R.log}">기록 보기</button></div>${R.log ? `<ul class="w plog">${R.log.map(l => `<li><span>${day(l.at.slice(0, 10))} ${l.at.slice(11)}</span><b>${esc(l.act)}</b><span>${[l.people ? `번호 ${l.people}명` : '', l.names ? `영문 이름 ${l.names}명` : '', esc(l.why || '')].filter(Boolean).join(', ')}</span></li>`).join('') || '<li>아직 기록이 없습니다.</li>'}</ul>` : ''}
    <div class="w pp"><span></span><span>이름</span><span>동의받은 날</span><span>여권번호</span>${R.d.ppl.map((p, i) => { const r = passRow(b, i + 1); return `<span>${i + 1}</span><span class="ppn" id="pn${i}">${esc(p.name) || '<span class="mute">미정</span>'}</span><input id="r-p${i + 1}-on" data-p="${i}.on" type="date" max="${D.today}" aria-label="${i + 1}번 여권번호 동의받은 날" value="${esc(p.on)}"><input id="r-p${i + 1}-passport_no" data-p="${i}.passport_no" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="${i + 1}번 여권번호" placeholder="${r?.tail ? '•••' + esc(r.tail) : p.on ? '' : '동의 먼저'}" value="${esc(p.passport_no ?? R.seen?.[i + 1] ?? '')}" ${p.on || p.passport_no ? '' : 'disabled'}><small class="pm" id="pm${i}">${passNote(p, r)}</small>`; }).join('')}</div>
    <div class="w pa"><label>동의받은 날이 빈 사람 모두에게<input type="date" id="pall" max="${D.today}" value="${D.today}"></label><button type="button" data-pall>날짜 넣기</button></div><small class="w mute">참가자 각자에게 여권 동의 안내의 회신을 받은 경우에만 넣으세요. 날짜를 지우고 저장하면 그 사람의 번호도 지워집니다.</small>`;
}
function passInput(i, k, p, t) {
  const b = D.bookings.find(x => x.booking_id === R.id), r = passRow(b, i + 1), e = $(`#r-p${i + 1}-passport_no`); if (!e) return; if (k === 'name') { $('#pn' + i).textContent = p.name || '미정'; return; }
  if (k === 'passport_no' && (t.value === (R.seen?.[i + 1] ?? '') || t.value === '' && !r?.tail)) p.passport_no = null;
  if (k === 'on') { e.disabled = !(p.on || p.passport_no); if (!r?.tail) e.placeholder = p.on ? '' : '동의 먼저'; } $('#pm' + i).innerHTML = passNote(p, r);
}
let seenTimer; const hidePass = () => { clearTimeout(seenTimer); if (!R?.seen) return; const s = R.seen; R.seen = null; R.d?.ppl.forEach((p, i) => { const e = $(`#r-p${i + 1}-passport_no`); if (e && p.passport_no == null && s[i + 1]) e.value = ''; }); const t = $('[data-pshow]'), b = D.bookings.find(x => x.booking_id === R.id); if (t && b) t.textContent = `번호 보기 (${passOf(b).n}명)`; };
async function showPass() {
  if (R.seen) return hidePass(); const id = R.id, t = $('[data-pshow]'); t.disabled = true; let l; try { l = await db.openPassports(id); } catch (e) { toast('번호를 불러오지 못했습니다. ' + failText(e)); } if (R?.id !== id || !R.d) return; const u = $('[data-pshow]'); if (u) u.disabled = false; if (!l) return;
  R.seen = Object.fromEntries(l.map(x => [x.seq, x.no])); R.d.ppl.forEach((p, i) => { const e = $(`#r-p${i + 1}-passport_no`); if (e && p.passport_no == null) e.value = R.seen[i + 1] || ''; }); if (u) u.textContent = '번호 가리기'; clearTimeout(seenTimer); seenTimer = setTimeout(hidePass, 6e4); toast('1분 뒤에 다시 가립니다. 본 기록을 남겼습니다.');
}
async function showLog() { const id = R.id; if (R.log) R.log = null; else { let l; try { l = await db.passportLog(id); } catch (e) { toast('기록을 불러오지 못했습니다. ' + failText(e)); } if (R?.id !== id || !l) return; R.log = l; } panel(); $('[data-plog]')?.focus(); }
function saveSheet() {
  const b = D.bookings.find(x => x.booking_id === R.id), { v, outs, ppl, ext } = R.d, n = s => s === '' ? null : Number(s), seen = new Set();
  for (const [i, o] of outs.entries()) {
    const k = o.day + o.kind, p = o.people.trim(); let bad = seen.has(k) ? '같은 날짜에 같은 구분이 두 번 있습니다. 한 줄로 합쳐 주세요.' : p && !(/^\d{1,3}$/.test(p) && +p >= 1 && +p <= b.people) ? `외부라운딩과 관광 인원은 1명부터 ${b.people}명까지 적을 수 있습니다.` : ''; seen.add(k);
    if (bad) { toast(bad); $(`[data-ou="${i}.people"]`).focus(); return; }
  }
  const q = ext.findIndex(x => !/^[1-9]\d{0,3}$/.test(x.qty.trim())); if (q >= 0) { toast(`${ext[q].name}: 수량을 1 이상으로 적어 주세요.`); $('#exq' + q).focus(); return; }
  if (v.end_date && v.end_date < b.departure_date) { toast('종료일이 출발일보다 빠릅니다.'); $('#r-end_date').focus(); return; }
  const pass = []; for (const [i, p] of (noPass(b) ? [] : ppl).entries()) {
    const r = passRow(b, i + 1), no = p.passport_no == null ? null : p.passport_no.replace(/[\s-]/g, '').toUpperCase(), bad = (t, k) => { toast(`${i + 1}번 ${t}`); $(`#r-p${i + 1}-${k}`).focus(); };
    if (no && !p.on) return bad('여권번호 동의를 받은 날을 먼저 적어 주세요.', 'on'); if (p.on > D.today) return bad('동의받은 날은 오늘까지만 적을 수 있습니다.', 'on'); if (no && passOf(b).shut) return bad('보관 기간이 지난 팀이라 여권번호를 넣을 수 없습니다.', 'passport_no'); if (no && !/^[A-Z0-9]{5,20}$/.test(no)) return bad('여권번호를 확인해 주세요. 영문과 숫자만 적습니다.', 'passport_no');
    if (p.on !== (r?.on || '') || no || no === '' && r?.tail) pass.push({ seq: i + 1, on: p.on || null, no: p.on ? no : null });
  }
  const { partner, memo, ...ops } = v; for (const k in ops) ops[k] = ops[k].trim() || null; if (ops.first_dinner === String(autoDinner(b))) ops.first_dinner = null;
  const data = { extras: ext.map(x => ({ id: x.id, price: x.price, amount: x.amount, currency: x.currency, qty: Number(x.qty), pay: x.pay })), ops, partner: partner.trim(), memo: memo.trim(), outs: outs.map(o => ({ day: Number(o.day), kind: o.kind, name: o.name.trim() || null, people: n(o.people.trim()) })), ppl: ppl.map((p, i) => ({ seq: i + 1, ...Object.fromEntries(NK.map(k => [k, p[k].trim() || null])) })).filter(p => NK.some(k => p[k])), pass };
  hidePass(); R.log = null;
  act(() => db.saveSheet(b.booking_id, data), { msg: `${b.customer_name} 행사 정보와 명단을 저장했습니다.`, sheet: true });
}
function pasteRows(t, text) {
  const [i, k] = t.dataset.p.split('.'), g = { M: 'M', F: 'F', 남: 'M', 여: 'F', 남자: 'M', 여자: 'F' }, lines = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n'); let lost = 0;
  lines.forEach((l, n) => { const c = l.split('\t').map(x => x.trim()), row = R.d.ppl[+i + n]; if (!row) { lost++; return; } const from = k === 'name' && c.length > 1 && (g[c[0].toUpperCase()] || !c[0]) ? 0 : PK.indexOf(k); c.forEach((x, j) => { const key = PK[from + j]; if (key) row[key] = key === 'gender' ? g[x.toUpperCase()] || '' : x.slice(0, key === 'name' ? 60 : 20); }); if (!row.passport_no) row.passport_no = null; });
  panel(); $('#' + t.id).focus(); toast(lost ? `팀 인원보다 ${lost}줄이 많아 빼고 넣었습니다. 저장을 눌러야 남습니다.` : `${lines.length}명을 넣었습니다. 저장을 눌러야 남습니다.`);
}
function openSheet(id, k) { if (busy) return; if (R?.id !== id) { hidePass(); F = C = null; S.sel = null; R = { id, d: null }; draw(); $('#panel').scrollTop = 0; } const t = k && ($('#r-' + k) || (/passport/.test(k) ? $('#r-pass') : null)); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } else $('#panel').focus(); }

// 배차: 항공편과 인원, 기준값으로 차량 시각을 계산한다. 시각은 모두 현지 시각이다.
const tmin = (s, m) => new Date(Date.parse(s + 'Z') + m * 6e4).toISOString().slice(0, 16);
const mid = (kind, d) => ({ 픽업: 'in', 샌딩: 'out' }[kind] || 'g' + d);
const opt = (v, t, s) => `<option value="${esc(v)}" ${String(v) === String(s) ? 'selected' : ''}>${esc(t)}</option>`;

function carOf(m, people, golf) {
  const v = D.vehicles.find(x => x.id === m.vehicle_id) || D.vehicles.find(x => x.seats >= people) || D.vehicles.at(-1); if (!v) return null;
  const count = m.vehicle_count || (golf ? 1 : Math.ceil(people / v.seats)), runs = golf ? Math.ceil(people / (v.seats * count)) : 1;
  return { name: v.name, count, runs, lack: golf ? 0 : Math.max(0, people - v.seats * count) };
}

function trips(b, saved = b.moves) {
  const s = D.settings, get = (k, d = 0) => moveOf(b, k, d, saved), off = m => selfRide(b, m);
  const mi = get('픽업'), mo = get('샌딩'), fi = !off(mi) && mi.flight_at?.slice(0, 16), fo = !off(mo) && mo.flight_at?.slice(0, 16);
  const n = b.nights ?? 0, { first, last } = span(b, saved), r = [];
  const add = (kind, d, m, x) => { const car = carOf(m, b.people, kind === '골프장'), bad = [...x.bad]; if (car?.lack) bad.push(`${car.lack}명이 탈 자리가 없음`); r.push({ id: mid(kind, d), kind, d, b, m, off: off(m), car, ...x, bad: off(m) ? [] : bad }); };
  const meet = fi && tmin(fi, mi.lead_min ?? s.pickup_meet_min), send = fo && tmin(fo, -(mo.lead_min ?? s.sending_min));
  add('픽업', 0, mi, { date: first, go: fi ? tmin(fi, -s.pickup_go_min) : null, meet: meet || null, flight: fi || null, way: '공항 → 호텔', bad: !fi ? ['도착 시각'] : first < b.departure_date || first > plus(b.departure_date, 1) ? ['도착 날짜가 출발일과 다름'] : [] });
  for (let i = 0; i <= n; i++) {
    const ext = b.outs.find(o => o.day === i && o.kind === '외부라운딩'), to = ext?.name && (ext.people ?? b.people) >= b.people ? esc(ext.name) : '골프장';
    if (dayPlan(b, i)?.k !== '라운드' && !ext) continue;
    const m = get('골프장', i), date = plus(first, i), pm = m.round_part ? m.round_part === '오후' : weekend(date), full = m.round_part === '종일';
    // 도착하는 날은 공항에서 언제 골프장으로 가는지 알 수 없으므로 직접 적게 한다.
    const at = (m.start_time || (i === 0 && !off(mi) ? '' : pm ? s.golf_go_weekend : s.golf_go_weekday)).slice(0, 5), go = at ? `${date}T${at}` : null, bad = [];
    if (!go) bad.push(`${day(date)} 골프장 출발 시각`); else if (meet && go < meet) bad.push(`${day(date)} 골프장 출발이 공항 픽업보다 빠름`); else if (send && !off(m) && !full && tmin(go, s.golf_back_min + (carOf(m, b.people, true)?.runs - 1 || 0) * s.golf_gap_min) > send) bad.push(`${day(date)} 라운드에서 돌아오기 전에 공항 샌딩`);
    add('골프장', i, m, { date, go, meet: go, full, back: go && !full ? tmin(go, s.golf_back_min) : null, way: i === 0 && !off(mi) ? '공항 또는 호텔 → ' + to : '호텔 → ' + to, bad });
  }
  add('샌딩', 0, mo, { date: send ? send.slice(0, 10) : last, go: send || null, meet: send || null, flight: fo || null, way: '호텔 → 공항', bad: !fo ? ['이륙 시각'] : fo.slice(0, 10) < last || fo.slice(0, 10) > plus(last, 1) ? ['이륙 날짜가 돌아오는 날과 다름'] : [] });
  return r;
}
const carText = c => !c ? '차량 없음' : `${c.name}${c.count > 1 ? ` ${c.count}대` : ''}${c.runs > 1 ? `, ${c.runs}차로 나눠서` : ''}`;
const hm = (t, d) => t ? (t.slice(0, 10) === d ? '' : day(t.slice(0, 10)) + ' ') + t.slice(11) : '';
const goText = (x, d) => !x.go ? '<span class="warn">미정</span>' : Array.from({ length: x.car?.runs || 1 }, (_, i) => hm(tmin(x.go, i * D.settings.golf_gap_min), d)).join(', ');

function board() {
  const d = S.day ??= D.today, all = D.bookings.filter(b => b.booking_status !== '예약취소').flatMap(b => trips(b)), on = (x, d) => x.date === d || x.go?.slice(0, 10) === d || x.meet?.slice(0, 10) === d;
  const mine = all.filter(x => on(x, d)), rows = mine.filter(x => !x.off).sort((a, b) => (a.go || 'z').localeCompare(b.go || 'z') || a.b.booking_id - b.b.booking_id), self = [...new Set(mine.filter(x => x.off && x.kind === '골프장').map(x => x.b.customer_name))];
  const next = all.filter(x => !x.off).map(x => x.go?.slice(0, 10) || x.date).filter(x => x > d).sort()[0], s = D.settings, cars = rows.reduce((n, x) => n + (x.car?.count || 0), 0);
  const todo = D.bookings.filter(b => ['예약확정', '출발완료'].includes(b.booking_status)).map(b => [b, trips(b).filter(x => x.date >= D.today).flatMap(x => x.bad)]).filter(x => x[1].length).sort((a, b) => a[0].departure_date.localeCompare(b[0].departure_date));
  const n = (k, t, u) => `<label>${t}${u ? ` (${u})` : ''}<input name="${k}" required ${u ? `type="number" min="${{ golf_gap_min: 1, golf_back_min: 60 }[k] || 0}" max="${k === 'golf_gap_min' ? 600 : 1440}" inputmode="numeric" value="${s[k]}"` : `type="time" value="${s[k].slice(0, 5)}"`}></label>`;
  $('#list').innerHTML = `${todo.length ? `<div class="note todo"><b>정해야 할 것</b><ul>${todo.map(([b, t]) => `<li><button class="lk" data-b="${b.booking_id}">${esc(b.customer_name)}</button> <span>${day(b.departure_date)} 출발: ${esc(t.join(', '))}</span></li>`).join('')}</ul></div>` : ''}
    <div class="gh"><strong>${day(d)}${d === D.today ? ' 오늘' : ''}</strong><div class="hb"><button data-day="-1">전날</button><button data-day="0">오늘</button><button data-day="1">다음 날</button><input id="mday" type="date" aria-label="날짜 고르기" value="${d}"></div></div>
    ${rows.length ? `<p class="mute">이동 ${rows.length}건, 차량 ${cars}대. 시각은 현지 시각입니다.</p><table class="mt"><thead><tr><th>차량 출발</th><th>손님 만남</th><th>구간</th><th>팀</th><th class="n">인원</th><th>차량</th><th>항공편, 돌아오는 차</th></tr></thead><tbody>${rows.map(x => `<tr class="${x.b.booking_id === S.sel ? 'on' : ''}">
      <td data-l="차량 출발"><b>${goText(x, d)}</b></td><td data-l="손님 만남">${x.kind === '픽업' ? hm(x.meet, d) || '<span class="warn">미정</span>' : x.way.startsWith('공항') ? '장소 확인' : '호텔 로비'}</td><td data-l="구간">${x.way}</td><td data-l="팀"><span><button class="lk" data-b="${x.b.booking_id}">${esc(x.b.customer_name)}</button>${x.b.booking_status === '예약대기' ? ' <small class="mute">예약대기</small>' : ''}</span></td><td class="n" data-l="인원">${x.b.people}명</td>
      <td data-l="차량"><span>${esc(carText(x.car))}${x.car?.lack ? `<br><span class="warn">${x.car.lack}명 자리 부족</span>` : ''}</span></td><td data-l="${x.kind === '골프장' ? '돌아오는 차' : '항공편'}">${x.kind === '골프장' ? x.back ? `골프장에서 ${goText({ ...x, go: x.back }, d)}쯤` : x.full ? '36홀, 시각 확인' : '-' : x.flight ? `${esc(x.m.flight_no || '편명 없음')} ${x.kind === '픽업' ? '도착' : '이륙'} ${hm(x.flight, d)}` : '<span class="warn">미정</span>'}</td></tr>`).join('')}</tbody></table>`
    : `<div class="note"><p>이날 배차할 이동이 없습니다.</p>${next ? `<button data-jumpday="${next}">다음 배차 날로 가기, ${day(next)}</button>` : ''}</div>`}
    ${self.length ? `<p class="mute" style="margin-top:10px">직접 이동으로 뺀 팀: ${esc(self.join(', '))}. 예약 상세에서 바꿀 수 있습니다.</p>` : ''}
    <details style="margin-top:18px"><summary>배차 기준 바꾸기</summary><form id="fs" class="rules">${n('pickup_go_min', '픽업 차량 출발, 도착 전', '분')}${n('pickup_meet_min', '손님 만남, 도착 후', '분')}${n('sending_min', '공항 샌딩, 이륙 전', '분')}${n('golf_gap_min', '골프장 차수 간격', '분')}${n('golf_back_min', '돌아오는 차, 골프장으로 떠난 뒤', '분')}${n('golf_go_weekday', '평일 골프장 출발')}${n('golf_go_weekend', '주말 골프장 출발')}<button class="w">기준 저장</button><small class="w mute">차량별 손님 수: ${D.vehicles.map(v => `${esc(v.name)} ${v.seats}명`).join(', ')}. 바꿀 값이 있으면 말씀해 주세요.</small></form></details>`;
}

// 예약 상세의 이동 입력칸
const mvOpen = b => Object.fromEntries(trips(b).map(x => { const m = x.m, f = m.flight_at || ''; return [x.id, { kind: x.kind, day_no: x.d, veh: x.off ? 'self' : m.vehicle_id || '', count: m.vehicle_count || '', no: m.flight_no || '', air: m.airport || '', date: f.slice(0, 10) || (x.kind === '골프장' ? '' : x.date), time: f.slice(11, 16), start: (m.start_time || '').slice(0, 5), part: m.round_part || '', lead: m.lead_min ?? '' }]; }));
const mvRows = () => Object.values(draft.mv).map(r => { const g = r.kind === '골프장', i = v => v === '' ? null : Number(v); return { kind: r.kind, day_no: r.day_no, flight_no: g ? null : r.no.trim() || null, airport: g ? null : r.air.trim() || null, flight_at: !g && r.date && r.time ? `${r.date}T${r.time}` : null, start_time: g ? r.start || null : null, vehicle_id: r.veh === 'self' ? null : i(r.veh), vehicle_count: i(r.count), lead_min: g ? null : i(r.lead), self_transport: r.veh === 'self', round_part: g ? r.part || null : null }; });
const mvLine = x => x.off ? '직접 이동합니다. 배차표에서 뺍니다.' : `${!x.go ? '' : x.kind === '픽업' ? `차량 출발 ${hm(x.go, '')}, 손님 만남 ${hm(x.meet, x.go.slice(0, 10))}. ` : x.kind === '골프장' ? `출발 ${day(x.date)} ${goText(x, x.date)}, ${x.full ? '36홀이라 돌아오는 시각은 따로 확인하세요' : `돌아오는 차 ${goText({ ...x, go: x.back }, x.date)}쯤`}. ` : `호텔 출발 ${hm(x.go, '')}. `}${esc(carText(x.car))}${x.bad.length ? `<br><span class="warn">${x.go ? '확인' : '필요'}: ${esc(x.bad.join(', '))}</span>` : ''}`;

function movePart(b, dis) {
  const o = draft.mv ??= mvOpen(b), list = trips(b, mvRows()), bad = trips(b).flatMap(x => x.bad).length, s = D.settings;
  const f = (id, k, t, a) => `<label>${t}<input id="${id}-${k}" data-m="${id}.${k}" value="${esc(o[id][k])}" ${a}></label>`;
  return `<details id="mv" ${draft.mvOpen ?? S.view === 'move' ? 'open' : ''}><summary>항공편과 배차${bad ? ` <span class="warn" style="margin-left:8px">정할 것 ${bad}개</span>` : ''}</summary><form id="fm">${list.filter(x => o[x.id]).map(x => { const id = x.id, g = x.kind === '골프장', self = o[id].veh === 'self'; return `<fieldset class="w mvf"><legend>${g ? `골프장 이동, 여행 ${x.d + 1}일째` : `공항 ${x.kind}`}</legend><div>
    <label>차량<select id="${id}-veh" data-m="${id}.veh">${opt('', '인원에 맞게 자동', o[id].veh)}${D.vehicles.map(v => opt(v.id, `${v.name} (${v.seats}명)`, o[id].veh)).join('')}${opt('self', '직접 이동', o[id].veh)}</select></label>
    ${g ? `<label>라운딩 시간대<select id="${id}-part" data-m="${id}.part">${opt('', '자동', o[id].part)}${opt('오전', '오전', o[id].part)}${opt('오후', '오후', o[id].part)}${opt('종일', '36홀 (오전, 오후)', o[id].part)}</select></label>` : ''}${self ? '' : `${f(id, 'count', '대수', 'type="number" min="1" max="20" inputmode="numeric" placeholder="자동"')}${g ? f(id, 'start', x.way.startsWith('공항') ? '골프장으로 출발' : '호텔 출발 (비우면 기준)', 'type="time"') : `${f(id, 'date', x.kind === '픽업' ? '현지 도착 날짜' : '현지 이륙 날짜', 'type="date"')}${f(id, 'time', x.kind === '픽업' ? '현지 도착 시각' : '현지 이륙 시각', 'type="time"')}${f(id, 'no', '항공편', 'maxlength="20" autocomplete="off"')}${f(id, 'air', '현지 공항', 'maxlength="40" autocomplete="off"')}${f(id, 'lead', x.kind === '픽업' ? '손님 만남, 도착 후 (분)' : '호텔 출발, 이륙 전 (분)', `type="number" min="0" max="1440" inputmode="numeric" placeholder="${x.kind === '픽업' ? s.pickup_meet_min : s.sending_min}"`)}`}`}
    <p class="w" id="${id}-line" aria-live="polite">${mvLine(x)}</p></div></fieldset>`; }).join('')}<button class="go w" ${dis}>항공편과 배차 저장</button></form></details>`;
}

function preview(b) {
  const a = num(draft.amount); if (a <= 0) return '';
  const left = b.total - b.paid + (draft.kind === 'out' ? a : -a);
  if (b.booking_status === '예약취소') return draft.kind === 'out' && a > b.paid ? '<span class="warn">받은 돈보다 많은 환불입니다.</span>' : `저장하면 보관 중인 돈이 ${won(b.paid + (draft.kind === 'out' ? -a : a))}입니다.`;
  return left < 0 ? `<span class="warn">남은 금액보다 ${won(-left)} 많습니다. 금액을 확인하세요.</span>` : `저장하면 남은 금액이 ${won(left)}입니다.`;
}

const prod = () => D.products.find(p => p.id === F.product);
const ready = () => F.product && F.departure && F.people >= 1 && F.people <= 999 && F.nights !== '' && F.nights >= 0 && F.nights <= 60 && (!prod()?.tees.length || F.tee);

function quoteBox() {
  const el = $('#nq'); if (!el) return; el.classList.toggle('old', Q.state === 'wait');
  const q = Q.q, same = F.name.trim() && D.bookings.some(b => b.booking_id !== F.booking && b.booking_status !== '예약취소' && b.customer_name === F.name.trim() && b.departure_date === F.departure);
  let h;
  if (!ready()) h = '<span class="mute">상품, 출발일, 인원을 넣으면 판매가가 계산됩니다.</span>';
  else if (Q.state === 'fail') h = `<span class="warn">계산하지 못했습니다.</span> ${esc(Q.msg)}<div class="acts"><button type="button" data-requote>다시 계산</button></div>`;
  else if (!q) h = '<span class="mute">계산 중입니다.</span>';
  else if (q.total == null) h = `<span class="warn">정해지지 않은 요금이 있어 저장할 수 없습니다.</span><ul>${q.missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>`;
  else {
    const dep = Math.min(q.total, (prod().region === 'overseas' ? D.settings.deposit_overseas : D.settings.deposit_domestic) * F.people), due = new Date(Date.parse(F.departure) - D.settings.balance_due_days * 864e5).toISOString().slice(0, 10);
    h = `<span>판매 총액</span><strong>${won(q.total)}</strong><span>1인당 ${won(Math.round(q.total / F.people))}</span><dl>${q.lines.map(l => `<dt>${esc(l.name)}</dt><dd>${won(l.amount)}</dd>`).join('')}<dt class="t">원가</dt><dd class="t">${won(q.cost)}</dd><dt>수수료</dt><dd>${won(q.fee_tgt + q.fee_agency)}</dd><dt class="t">예약금</dt><dd class="t">${won(dep)}</dd><dt>잔금 기한</dt><dd>${day(due)}</dd></dl>${due < D.today ? '<p class="warn">잔금 기한이 이미 지났습니다. 예약할 때 전액을 받아야 합니다.</p>' : ''}`;
  }
  if (same) h += `<p class="warn">같은 날 출발하는 같은 이름의 팀이 이미 있습니다.</p>`;
  el.innerHTML = h; const go = $('#ngo'); go.disabled = busy || Q.state !== 'ok' || q?.total == null;
}

function requote(now) {
  clearTimeout(qTimer); const n = ++qSeq;
  if (!ready()) { Q = { state: 'idle' }; quoteBox(); return; }
  Q = { state: 'wait', q: Q.q }; quoteBox();
  qTimer = setTimeout(async () => {
    try { const q = await db.quote(F); if (n === qSeq) Q = { state: 'ok', q }; } catch (e) { if (n === qSeq) Q = { state: 'fail', msg: failText(e) }; }
    if (n === qSeq && F) quoteBox();
  }, now ? 0 : 450);
}

function openForm(b) {
  F = b ? { booking: b.booking_id, name: b.customer_name, phone: b.customer_phone || '', product: b.product_uid, departure: b.departure_date, nights: b.nights, people: b.people, options: b.options, tee: b.tee_hour || '', channel: b.source_channel || '', memo: b.memo || '' }
    : { booking: null, request: crypto.randomUUID(), name: '', phone: '', product: '', departure: '', nights: '', people: 4, options: [], tee: '', channel: '전화', memo: '' };
  C = R = null; if (!b) S.sel = null; Q = { state: 'idle' }; draw(); $('#panel').scrollTop = 0; $('#nn').focus(); requote(true);
}

function form() {
  const p = prod(), o = (v, t, s) => `<option value="${esc(v)}" ${String(v) === String(s) ? 'selected' : ''}>${esc(t)}</option>`, ch = F.channel && !CHANNELS.includes(F.channel) ? [F.channel, ...CHANNELS] : CHANNELS;
  $('#panel').innerHTML = `<div class="ph"><strong>${F.booking ? '예약 내용 바꾸기' : '새 예약'}</strong><button data-close>닫기</button></div>
  <form id="fn" style="margin-top:14px"><label class="w">팀 이름<input id="nn" data-n="name" maxlength="80" autocomplete="off" value="${esc(F.name)}"></label>
    <label class="w">상품<select id="np" data-n="product">${o('', '고르세요', F.product)}${D.products.filter(x => x.active || x.id === F.product).map(x => x.items.length ? o(x.id, x.title, F.product) : `<option disabled>${esc(x.title)} (원가 입력 전)</option>`).join('')}</select></label>
    <label>출발일<input id="nd" data-n="departure" type="date" min="${D.today}" value="${esc(F.departure)}"></label><label>박수<input id="ni" data-n="nights" type="number" min="0" max="60" inputmode="numeric" value="${esc(F.nights)}"></label>
    <label>인원<input id="nc" data-n="people" type="number" min="1" max="999" inputmode="numeric" value="${esc(F.people)}"></label>
    ${p?.tees.length ? `<label>티오프 시간대<select id="nt" data-n="tee">${o('', '고르세요', F.tee)}${p.tees.map(x => o(x, x + '시대', F.tee)).join('')}</select></label>` : ''}
    ${p?.options.length ? `<fieldset class="w"><legend>선택 항목</legend>${p.options.map(x => `<label class="ck"><input type="checkbox" id="no${x.id}" data-o="${x.id}" ${F.options.includes(x.id) ? 'checked' : ''}>${esc(x.name)}</label>`).join('')}</fieldset>` : ''}
    <div class="w" id="nq" aria-live="polite"></div>
    <label>연락처<input id="nh" data-n="phone" type="tel" maxlength="40" autocomplete="off" value="${esc(F.phone)}"></label><label>문의 경로<select id="nl" data-n="channel">${o('', '선택 안 함', F.channel)}${ch.map(x => o(x, x, F.channel)).join('')}</select></label>
    <label class="w">메모<input id="nm" data-n="memo" maxlength="300" value="${esc(F.memo)}"></label><button class="go w" id="ngo">${F.booking ? '바꾼 내용 저장' : '예약대기로 저장'}</button></form>`;
  quoteBox();
}

// 인원표의 한 칸을 고치는 패널. 게스트는 지역별로, 나머지는 팀별로 적는다.
function headRows() {
  if (C.item === 'guest') return (S.area ? [S.area] : [...new Set([...D.products.map(p => p.place), ...D.guests.map(g => g.place)])].filter(Boolean).sort()).map((p, i) => ({ key: 'g' + i, place: p, name: p, sub: '팀과 별도로 온 게스트', auto: 0, n: guestsOn(C.date, p), max: 999 }));
  return counted().filter(b => dayNo(b, C.date) !== null).sort((a, b) => a.booking_id - b.booking_id).map(b => { const h = headOf(b, C.date, C.item); return { key: String(b.booking_id), b, name: b.customer_name, sub: `팀 ${b.people}명, 자동 ${h.auto}명`, auto: h.auto, n: h.n, max: b.people }; });
}
const headVal = v => /^\d{1,3}$/.test(String(v).trim()) ? Number(v) : null;
const HINT = { ext: '적은 인원만큼 그날의 오전·오후 라운딩과 중식에서 자동으로 뺍니다.', tour: '관광을 적어도 라운딩과 식사 인원은 그대로입니다. 다르면 그 항목에서 고치세요.', guest: '게스트는 라운딩과 식사 인원에 더하지 않고 따로 셉니다.' };
function headForm() {
  const rows = headRows(); C.vals ??= Object.fromEntries(rows.map(r => [r.key, r.n]));
  $('#panel').innerHTML = `<div class="ph"><strong>${day(C.date)} 인원 고치기</strong><button data-close>닫기</button></div>
  <form id="fh" style="margin-top:14px" novalidate><label class="w">항목<select id="hi">${COUNTS.filter(x => x[0] !== 'tbd').map(x => opt(x[0], x[1], C.item)).join('')}</select></label>${HINT[C.item] ? `<small class="w mute">${HINT[C.item]}</small>` : ''}
    ${rows.map(r => `<div class="w hr"><span>${r.b ? `<button type="button" class="lk" data-b="${r.key}">${esc(r.name)}</button>` : `<b>${esc(r.name)}</b>`}<br><small class="mute">${r.sub}</small></span><div class="st"><button type="button" data-step="-1" data-id="${r.key}" aria-label="${esc(r.name)} 한 명 빼기">−</button><input id="h${r.key}" data-h="${r.key}" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="${esc(r.name)} 인원" value="${esc(C.vals[r.key] ?? r.n)}"><button type="button" data-step="1" data-id="${r.key}" aria-label="${esc(r.name)} 한 명 더하기">+</button></div></div>${r.b && ['ext', 'tour'].includes(C.item) ? `<div class="w quick"><button type="button" data-all="${r.key}" data-n="${r.max}">${esc(r.name)} 전원 ${r.max}명</button></div>` : ''}`).join('') || '<p class="w mute">이날 일정이 있는 팀이 없습니다.</p>'}
    <p class="w" id="hs" aria-live="polite"></p><button class="go w" id="hgo">저장</button><button type="button" class="w" data-auto>${C.item === 'guest' ? '모두 0명으로' : '자동 계산값으로 되돌리기'}</button>
    <small class="w mute">팀 인원, 요금, 배차 차량은 그대로입니다.</small></form>`;
  headSum();
}
function headSum() {
  const rows = headRows(), v = rows.map(r => headVal(C.vals[r.key])), over = rows.filter((r, i) => v[i] > r.max);
  $('#hs').innerHTML = v.includes(null) ? '<span class="warn">0부터 999까지 숫자로 적어 주세요.</span>' : `합계 <b>${v.reduce((s, x) => s + x, 0)}명</b>${over.length ? `<br><span class="warn">팀 인원보다 많습니다: ${esc(over.map(r => r.name).join(', '))}</span>` : ''}`;
  $('#hgo').disabled = busy || !rows.length || v.includes(null);
}

function panel() {
  const b = cur(), el = $('#panel'), on = !!(b || F || C || R); document.body.classList.toggle('open', on); el.hidden = !on; $('#new').disabled = !D; if (F) return form(); if (C) return headForm(); if (R) return sheetForm(); if (S.view === 'settle') return SV.panel(); if (!b) return;
  const short = Math.max(0, Math.min(b.deposit_total, b.total) - b.paid), off = b.booking_status === '예약취소', dis = busy ? 'disabled' : '';
  el.innerHTML = `<div class="ph"><div><strong>${esc(b.customer_name)}</strong><span class="mute">${esc(b.booking_no)}, ${esc(b.booking_status)}</span></div><button data-close>닫기</button></div>
  <p style="margin-top:10px">${esc(b.product_title)}<br><span class="mute">${day(b.departure_date)} 출발, ${b.people}명, ${b.nights == null ? '' : b.nights + '박'}${b.partner_name ? ', ' + esc(b.partner_name) : ''}</span>${b.customer_phone ? `<br><span class="mute">${esc(b.customer_phone)}</span>` : ''}${b.memo ? `<br><span class="mute">${esc(b.memo)}</span>` : ''}</p>
  <div class="due ${b.overdue ? 'late' : ''}"><span>${off ? '취소한 예약, 보관 중인 돈' : b.balance < 0 ? '더 받은 금액' : '남은 금액'}</span><strong>${won(off ? b.paid : Math.abs(b.balance))}</strong><span>${off ? '' : `잔금 기한 ${day(b.balance_due_date)}. `}${state(b)}</span>
    ${b.booking_status === '예약대기' ? `<div><button class="go" data-confirm ${short || busy ? 'disabled' : ''}>예약 확정</button></div><small>${short ? `예약금 ${won(short)}이 더 들어오면 확정할 수 있습니다.` : '확정하면 원가와 수수료, 환율이 고정됩니다.'}</small><div class="acts"><button data-edit ${dis}>내용 바꾸기</button><button data-askcancel ${dis}>예약 취소</button></div>` : ''}
    ${draft.cancelOpen && b.booking_status === '예약대기' ? `<form id="fc" style="margin-top:12px"><label class="w">취소 사유<input id="cr" maxlength="100" value="${esc(draft.reason)}"></label>${b.paid > 0 ? `<small class="w warn">받은 돈 ${won(b.paid)}은 취소 후 환불로 따로 적어야 합니다.</small>` : ''}<button class="w" ${dis}>취소로 바꾸기</button></form>` : ''}</div>
  ${off ? '' : movePart(b, dis)}
  <h2>금액</h2><dl>${b.lines.map(l => `<dt>${esc(l.name)}</dt><dd>${l.amount == null ? '미정' : won(l.amount)}</dd>`).join('')}
    <dt class="t">원가</dt><dd class="t">${won(b.cost)}</dd><dt>더골프트렌드 수수료</dt><dd>${won(b.fee_tgt)}</dd>${b.fee_agency ? `<dt>에이전시 수수료</dt><dd>${won(b.fee_agency)}</dd>` : ''}
    ${b.extras.filter(x => x.pay === '잔금').map(x => `<dt>${esc(x.name)} × ${x.qty}</dt><dd>${won(x.krw)}</dd>`).join('')}
    ${b.adjustment ? `<dt>조정: ${esc(b.adjustment_note)}</dt><dd>${won(b.adjustment)}</dd>` : ''}<dt class="t">판매 총액</dt><dd class="t">${won(b.total)}</dd><dt>1인당</dt><dd>${won(b.per_person)}</dd>${b.extras.filter(x => x.pay === '현지').map((x, i) => `<dt ${i ? '' : 'class="t"'}>현지에서 받기: ${esc(x.name)} × ${x.qty}</dt><dd ${i ? '' : 'class="t"'}>${won(x.krw)}</dd>`).join('')}</dl>
  ${off || b.booking_status === '출발완료' ? '' : `<details id="adj" ${draft.adjOpen ? 'open' : ''}><summary>할인이나 추가 요금 넣기</summary><form id="fa"><label>금액 (할인은 -)<input id="adjv" inputmode="text" value="${esc(draft.adj)}" placeholder="-50,000"></label><label>사유<input id="adjn" maxlength="100" value="${esc(draft.adjNote)}" placeholder="재방문 할인"></label><button class="w" ${dis}>조정 저장</button>${b.adjustment ? '<small class="w mute">새로 저장하면 지금 조정을 대신합니다. 0을 넣으면 없앱니다.</small>' : ''}</form></details>`}
  <h2>입금과 환불</h2><ul class="pay">${b.ledger.filter(l => ['여행 대금', '취소 환불'].includes(l.category)).map(l => `<li><span class="${l.voided ? 'void' : ''}">${day(l.date)} ${l.kind === '지출' ? '환불' : '입금'}${l.confirmed || l.voided ? '' : ' <b class="warn">확인 전</b>'}${l.memo ? `<br><small class="mute">${esc(l.memo)}</small>` : ''}</span><b class="n ${l.voided ? 'void' : ''}">${l.kind === '지출' ? '-' : ''}${won(l.amount)}</b><button data-void="${l.id}" data-on="${l.voided ? 0 : 1}" ${dis}>${l.voided ? '되살리기' : '취소'}</button></li>`).join('') || '<li class="mute">아직 입금이 없습니다.</li>'}</ul>
  <h2>새로 적기</h2><form id="fp"><label>구분<select id="pk"><option value="in">입금</option><option value="out" ${draft.kind === 'out' ? 'selected' : ''}>환불</option></select></label><label>날짜<input id="pd" type="date" required max="${D.today}" value="${esc(draft.date)}"></label>
    <label class="w">금액 (원)<input id="pa" inputmode="numeric" autocomplete="off" value="${esc(draft.amount)}" placeholder="0"></label>
    <div class="w quick">${!off && b.balance > 0 ? `${short ? `<button type="button" data-amt="${short}">예약금 ${won(short)}</button>` : ''}<button type="button" data-amt="${b.balance}">남은 금액 전부</button>` : ''}${off && b.paid > 0 ? `<button type="button" data-amt="${b.paid}" data-out>전액 환불</button>` : ''}</div>
    <label class="w">메모<input id="pm" maxlength="100" value="${esc(draft.memo)}"></label><p class="w" id="pv" aria-live="polite">${preview(b)}</p><button class="go w" ${dis}>저장</button></form>`;
}

function draw() { list(); panel(); }

function toast(msg, undo) {
  clearTimeout(toastTimer); const t = $('#toast'); t.replaceChildren(msg); t.hidden = false;
  if (undo) { const x = document.createElement('button'); x.textContent = '되돌리기'; x.onclick = undo; t.append(x); }
  toastTimer = setTimeout(() => { t.hidden = true; }, 7000);
}

function failText(e) {
  if (e.code === 'no_mcp' || ['server_not_connected', 'needs_reauth', 'consent_denied', 'permission_denied', 'not_authorized'].includes(e.code)) return 'Supabase Practice 연결을 쓸 수 없습니다. Claude에 로그인한 상태로 열고, 연결 사용을 허용해 주세요.';
  return e.message || '알 수 없는 오류입니다.';
}

async function refresh() {
  try { const [d] = await Promise.all([db.load(), S.view === 'settle' ? SV.load() : null]); D = d; draft ??= newDraft(); if (S.sel && !cur()) S.sel = null; if (F) { list(); $('#new').disabled = false; } else draw(); return true; }
  catch (e) {
    if (D) { toast('새로 불러오지 못했습니다. 화면의 숫자는 이전 값일 수 있습니다.'); return false; }
    $('#sum').textContent = '예약을 불러오지 못했습니다.';
    $('#list').innerHTML = `<div class="note"><p>${esc(failText(e))}</p>${globalThis.TGT_LIVE ? '' : '<p class="mute">연습용 데이터베이스가 오래 쓰이지 않아 멈췄을 수도 있습니다.</p>'}<button data-retry>다시 불러오기</button></div>`; return false;
  }
}

async function save() {
  if (busy || Q.state !== 'ok' || Q.q.total == null) return;
  if (!F.name.trim()) { toast('팀 이름을 입력하세요.'); $('#nn').focus(); return; }
  busy = true; quoteBox(); let r, err; const name = F.name.trim(), edit = !!F.booking;
  try { r = (await db.saveBooking({ ...F, name, total: Q.q.total }))[0]; } catch (e) { err = e; }
  busy = false;
  if (err) { quoteBox(); toast('저장을 확인하지 못했습니다. ' + failText(err) + (edit ? '' : ' 다시 눌러도 한 번만 저장됩니다.')); requote(true); return; }
  F = null; S.sel = r.id; S.filter = 'all'; S.q = $('#q').value = ''; draft = newDraft();
  if (await refresh()) toast(edit ? `${name} 예약을 바꿨습니다.` : `${name} 예약을 저장했습니다. 예약번호 ${r.no}`); else panel();
  $('#panel').scrollTop = 0; $('#panel').focus();
}

async function act(fn, done, undo) {
  if (busy) return; busy = true; panel();
  let ok = false, err;
  try { ok = (await fn()).length > 0; } catch (e) { err = e; }
  busy = false;
  if (ok && done.reset) draft = { ...newDraft(), mv: draft.mv, mvOpen: draft.mvOpen };
  if (ok && done.moves) draft.mv = null;
  if (ok && done.heads && C) C.vals = null;
  if (ok && done.sheet && R) R.d = null;
  const fresh = await refresh(); if (!fresh) panel();
  if (ok) { if (fresh) toast(done.msg, undo); }
  else toast(err ? '저장됐는지 확인하지 못했습니다. 위 목록을 보고 없으면 다시 저장하세요. ' + failText(err) : done.none || '바뀐 내용이 없습니다. 최신 내용을 다시 불러왔습니다.');
}

document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (t.id === 'reload') { t.disabled = true; refresh().then(ok => { t.disabled = false; if (ok) toast('최신 내용입니다.'); }); }
  else if (t.id === 'new') openForm();
  else if ('retry' in d) refresh();
  else if ('requote' in d) requote(true);
  else if ('edit' in d) openForm(cur());
  else if ('askcancel' in d) { draft.cancelOpen = !draft.cancelOpen; panel(); $('#cr')?.focus(); }
  else if (d.v) { const was = S.view; S.view = d.v; if (C || R) { C = R = null; panel(); } if (D) { list(); if (was !== S.view && [was, S.view].includes('settle')) { panel(); if (S.view === 'settle') SV.start(); } } }
  else if (d.ce) { if (busy) return; F = R = null; S.sel = null; C = { item: d.ce === 'tbd' ? 'am' : d.ce, date: d.d, vals: null }; draw(); $('#panel').scrollTop = 0; $('#panel').focus(); }
  else if (d.step) { C.vals[d.id] = Math.min(999, Math.max(0, (headVal(C.vals[d.id]) ?? 0) + +d.step)); $('#h' + d.id).value = C.vals[d.id]; headSum(); }
  else if (d.all) { C.vals[d.all] = +d.n; $('#h' + d.all).value = d.n; headSum(); }
  else if ('auto' in d) { for (const r of headRows()) { C.vals[r.key] = r.auto; $('#h' + r.key).value = r.auto; } headSum(); }
  else if (d.go) { S.from = d.go === '0' ? monday(D.today) : plus(S.from, +d.go); list(); document.querySelector(`[data-go="${d.go}"]`).focus(); }
  else if (d.day) { S.day = d.day === '0' ? D.today : plus(S.day, +d.day); list(); document.querySelector(`[data-day="${d.day}"]`).focus(); }
  else if (d.jumpday) { S.day = d.jumpday; list(); }
  else if (d.jump) { S.from = monday(d.jump); list(); }
  else if (d.f) { S.filter = d.f; if ('clear' in d) { S.q = ''; $('#q').value = ''; } list(); }
  else if (d.b) { const id = +d.b; F = C = R = null; if (id !== S.sel) { S.sel = id; draft = newDraft(); } draw(); $('#panel').scrollTop = 0; $('#panel').focus(); }
  else if (d.r) openSheet(+d.r, d.k);
  else if (d.pshow != null) { if (!busy) showPass(); }
  else if (d.plog != null) { if (!busy) showLog(); }
  else if (d.pall != null) { const v = $('#pall').value; if (!v || v > D.today) { toast('동의받은 날은 오늘까지만 적을 수 있습니다.'); return; } const l = R.d.ppl.filter(p => !p.on); l.forEach(p => { p.on = v; }); panel(); $('[data-pall]').focus(); toast(l.length ? `${l.length}명에게 날짜를 넣었습니다. 저장을 눌러야 남습니다.` : '날짜가 빈 사람이 없습니다.'); }
  else if (d.fl) { if (busy) return; const id = +d.id; F = C = R = null; if (S.sel !== id) { S.sel = id; draft = newDraft(); } draft.mvOpen = true; draw(); const x = $(`#${d.fl}-no`) || $(`#${d.fl}-veh`); x?.scrollIntoView({ block: 'center' }); x?.focus(); }
  else if (d.tg) {
    const b = D.bookings.find(x => x.booking_id === +d.id), k = d.tg, old = b.ops?.[k] ?? (k in opsOf(b) ? opsOf(b)[k] : null), put = v => act(() => db.saveOps(b.booking_id, { [k]: v }), { msg: v === old ? '되돌렸습니다.' : `${b.customer_name} ${t.getAttribute('aria-label').replace(b.customer_name, '').split(' 바꾸기')[0].trim()} 칸을 바꿨습니다.` }, v === old ? null : () => put(old)).then(() => { if (R?.d && R.id === b.booking_id) { R.d.v[k] = v == null ? '' : String(v); panel(); } document.querySelector(`[data-tg="${k}"][data-id="${b.booking_id}"]`)?.focus(); });
    put(tgNext(b, k));
  }
  else if (d.open) { const id = +d.open; S.open = S.open.includes(id) ? S.open.filter(x => x !== id) : [...S.open, id]; list(); document.querySelector(`[data-open="${id}"]`)?.focus(); }
  else if ('openall' in d) { const ids = [...document.querySelectorAll('[data-open]')].map(x => +x.dataset.open); S.open = ids.every(x => S.open.includes(x)) ? [] : ids; list(); $('[data-openall]').focus(); }
  else if ('ouadd' in d) { R.d.outs.push({ day: Math.min(1, D.bookings.find(x => x.booking_id === R.id).nights ?? 0), kind: '외부라운딩', name: '', people: '' }); panel(); $(`[data-ou="${R.d.outs.length - 1}.day"]`).focus(); }
  else if (d.exdel) { R.d.ext.splice(+d.exdel, 1); panel(); $('#exadd').focus(); }
  else if (d.oudel) { R.d.outs.splice(+d.oudel, 1); panel(); $('[data-ouadd]').focus(); }
  else if ('close' in d) close();
  else if (d.amt) { draft.amount = Number(d.amt).toLocaleString('ko-KR'); if ('out' in d) draft.kind = 'out'; else draft.kind = 'in'; panel(); $('#pa').focus(); }
  else if (d.void) { const id = +d.void, on = d.on === '1'; act(() => db.setVoid(id, on), { msg: on ? '취소했습니다. 줄은 기록으로 남습니다.' : '되살렸습니다.' }, () => act(() => db.setVoid(id, !on), { msg: '되돌렸습니다.' })); }
  else if ('confirm' in d) { const b = cur(); act(() => db.confirmBooking(b.booking_id), { msg: `${b.customer_name} 예약을 확정했습니다.`, none: '확정하지 못했습니다. 예약금과 상태를 확인하세요.' }); }
});
function close() { if (busy) return; if (R) { hidePass(); const id = R.id; R = null; draw(); document.querySelector(`.sh .lk[data-r="${id}"]`)?.focus(); return; } if (C) { const c = C; C = null; draw(); document.querySelector(`[data-ce="${c.item}"][data-d="${c.date}"]`)?.focus(); return; } if (F) { const back = F.booking; F = null; qSeq++; draw(); (back ? $('#panel') : $('#new')).focus(); return; } if (S.view === 'settle') return SV.close(); const id = S.sel; S.sel = null; draw(); document.querySelector(`[data-b="${id}"]`)?.focus(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (S.sel || F || C || R || S.view === 'settle' && SV.open())) close(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { S.q = t.value; if (C) { C = null; panel(); } if (D) list(); return; }
  if (F && t.dataset.o) { const id = +t.dataset.o; F.options = t.checked ? [...F.options, id] : F.options.filter(x => x !== id); requote(); return; }
  if (F && t.dataset.n) {
    const n = t.dataset.n; F[n] = ['people', 'nights', 'tee'].includes(n) && t.value !== '' ? Math.trunc(Number(t.value)) : t.value;
    if (n === 'product') { F.options = []; F.tee = ''; F.nights = prod()?.nights ?? ''; Q = { state: 'idle' }; form(); $('#np').focus(); }
    if (['product', 'departure', 'people', 'nights', 'tee'].includes(n)) requote(); else if (n === 'name') quoteBox(); return;
  }
  if (t.id === 'mday') { if (/^\d{4}-\d\d-\d\d$/.test(t.value) && t.value >= '2000') { S.day = t.value; } return; }
  if (t.dataset.m && cur()) {
    const [id, k] = t.dataset.m.split('.'); draft.mv[id][k] = t.value;
    if (k === 'veh') { draft.mvOpen = true; panel(); $('#' + t.id).focus(); } else for (const x of trips(cur(), mvRows())) { const p = $(`#${x.id}-line`); if (p) p.innerHTML = mvLine(x); }
    return;
  }
  if (R?.d && t.dataset.rk) { R.d.v[t.dataset.rk] = t.value; return; }
  if (R?.d && (t.dataset.ou || t.dataset.p)) { const [i, k] = (t.dataset.ou || t.dataset.p).split('.'); const row = R.d[t.dataset.ou ? 'outs' : 'ppl'][i]; row[k] = t.value;
    if (['name', 'on', 'passport_no'].includes(k) && t.dataset.p) passInput(+i, k, row, t); if (k === 'kind') { panel(); $(`[data-ou="${i}.kind"]`).focus(); } return; }
  if (R?.d && t.id === 'exadd') { const p = D.prices.find(x => x.id === t.value); if (p) { R.d.ext.push(exNew(p, D.bookings.find(x => x.booking_id === R.id))); panel(); $('#exq' + (R.d.ext.length - 1)).focus(); } return; }
  if (R?.d && t.dataset.ex) { const [i, k] = t.dataset.ex.split('.'); R.d.ext[i][k] = t.value; exSum(); return; }
  if (t.id === 'past') { S.past = t.checked; list(); $('#past').focus(); return; }
  if (C && t.dataset.h) { C.vals[t.dataset.h] = t.value; headSum(); return; }
  if (C && t.id === 'hi') { C.item = t.value; C.vals = null; draw(); $('#hi').focus(); return; }
  if (t.id === 'area' || t.id === 'wait') { if (t.id === 'area') S.area = t.value; else S.wait = t.checked; if (C) { C = null; panel(); } list(); $('#' + t.id).focus(); return; }
  const k = { cr: 'reason', pk: 'kind', pd: 'date', pa: 'amount', pm: 'memo', adjv: 'adj', adjn: 'adjNote' }[t.id]; if (!k) return;
  draft[k] = t.value; if (k === 'amount' || k === 'kind') $('#pv').innerHTML = preview(cur());
});
document.addEventListener('focusout', e => { if (['pa', 'adjv'].includes(e.target.id) && num(e.target.value)) { const k = e.target.id === 'pa' ? 'amount' : 'adj'; draft[k] = e.target.value = num(e.target.value).toLocaleString('ko-KR'); } });
document.addEventListener('toggle', e => { if (e.target.id === 'adj') draft.adjOpen = e.target.open; if (e.target.id === 'mv') draft.mvOpen = e.target.open; }, true);
// 외부라운딩이나 관광 이름이 추가 요금표에 있으면 요금도 함께 붙인다.
document.addEventListener('change', e => {
  const [i, k] = (e.target.dataset?.ou || '').split('.'); if (!R?.d || k !== 'name') return; const b = D.bookings.find(x => x.booking_id === R.id), o = R.d.outs[i], p = exList(b).find(x => x.kind === o.kind && x.name === o.name.trim());
  if (p && !R.d.ext.some(x => x.price === p.id)) { R.d.ext.push(exNew(p, b, p.unit === '1인' ? Number(o.people) || b.people : null)); toast(`${p.name} 요금을 아래 추가 요금에 붙였습니다.`); setTimeout(() => { const id = document.activeElement?.dataset?.ou, x = document.activeElement?.id; panel(); (id ? $(`[data-ou="${id}"]`) : x ? document.getElementById(x) : null)?.focus(); }); }
});
document.addEventListener('change', e => { if (e.target.id === 'mday') { list(); $('#mday').focus(); } const m = e.target.dataset.mn; if (m) { const v = e.target.value.trim(); act(() => db.saveNote(m, v), { msg: `${+m.slice(5)}월 메모를 ${v ? '저장했습니다' : '지웠습니다'}.` }); } });
document.addEventListener('paste', e => { const t = e.target, s = e.clipboardData?.getData('text/plain') || ''; if (R?.d && t.dataset?.p && /[\n\t]/.test(s.trim())) { e.preventDefault(); pasteRows(t, s); } });
document.addEventListener('submit', e => {
  e.preventDefault(); if (e.target.id === 'fn') { save(); return; }
  if (e.target.id === 'fr') { if (!busy && R?.d) saveSheet(); return; }
  if (e.target.id === 'fh') {
    if (busy || $('#hgo').disabled) return;
    const rows = headRows().map(r => { const v = headVal(C.vals[r.key]); return v === r.n ? null : r.b ? { booking: r.b.booking_id, day: dayNo(r.b, C.date), item: C.item, people: v === r.auto ? null : v } : { date: C.date, place: r.place, people: v }; }).filter(Boolean), guest = C.item === 'guest';
    if (!rows.length) { toast('바뀐 인원이 없습니다.'); return; }
    act(() => guest ? db.saveGuests(rows) : db.saveHeads(rows), { msg: `${day(C.date)} ${COUNTS.find(x => x[0] === C.item)[1]} 인원을 저장했습니다.`, heads: true }); return;
  }
  if (e.target.id === 'fs') { if (!busy) { const r = Object.fromEntries(new FormData(e.target)); act(() => db.saveRules(r), { msg: '배차 기준을 저장했습니다. 직접 적지 않은 시각은 모두 다시 계산했습니다.' }); } return; }
  const b = cur(); if (busy || !b) return;
  if (e.target.id === 'fm') {
    const half = Object.entries(draft.mv).find(([, r]) => r.kind !== '골프장' && r.veh !== 'self' && r.time && !r.date); if (half) { toast('날짜도 넣어 주세요.'); $(`#${half[0]}-date`).focus(); return; }
    act(() => db.saveMoves(b.booking_id, mvRows()), { msg: `${b.customer_name} 항공편과 배차를 저장했습니다.`, moves: true }); return;
  }
  if (e.target.id === 'fc') { const r = draft.reason.trim(); if (!r) { toast('취소 사유를 입력하세요.'); $('#cr').focus(); return; } act(() => db.cancelWaiting(b.booking_id, r), { msg: `${b.customer_name} 예약을 취소로 바꿨습니다.`, reset: true }); return; }
  if (e.target.id === 'fp') {
    const amount = num(draft.amount), refund = draft.kind === 'out';
    if (amount <= 0) { toast('금액을 입력하세요.'); $('#pa').focus(); return; }
    if (refund && amount > b.paid) { toast('받은 돈보다 많이 환불할 수 없습니다.'); $('#pa').focus(); return; }
    act(() => db.addPayment({ booking: b.booking_id, date: draft.date, amount, refund, memo: draft.memo.trim(), requestId: draft.requestId }), { msg: `${b.customer_name} ${refund ? '환불' : '입금'} ${won(amount)}을 저장했습니다.`, reset: true, none: '이미 저장된 내용입니다.' });
  } else if (e.target.id === 'fa') {
    const v = num(draft.adj), note = draft.adjNote.trim();
    if (draft.adj.trim() === '') { toast('금액을 입력하세요.'); $('#adjv').focus(); return; }
    if (v && !note) { toast('사유를 입력하세요.'); $('#adjn').focus(); return; }
    if (b.total - b.extra - b.adjustment + v < 0) { toast('할인이 판매 총액보다 큽니다.'); $('#adjv').focus(); return; }
    act(() => db.setAdjustment(b.booking_id, v, note), { msg: v ? '조정 금액을 저장했습니다.' : '조정을 없앴습니다.', reset: true });
  }
});

const GV = goods({ D: () => D, S, esc, won, day, opt, toast, refresh, failText, list }), SV = settle({ D: () => D, S, esc, won, day, opt, toast, refresh, failText, draw, endOf });
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S, draft, F, goods: GV.keep(), settle: SV.keep() }));
const start = d => { if (d?.S) { Object.assign(S, d.S); GV.restore(d.goods); SV.restore(d.settle); draft = d.draft; F = d.F || null; $('#q').value = S.q; } refresh().then(ok => { if (ok) GV.start(); if (ok && F) { draw(); requote(true); } }); };
hot?.ready ? hot.ready(start) : start(hot?.data);
