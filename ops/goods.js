// 상품과 요금 화면. app.js가 목록 자리(#list)를 넘겨주면 상품 목록, 원가와 수수료, 추가 요금표, 환율을 그린다. 홈페이지에 보일 내용은 product.js가 맡는다.
import * as db from './data.js?v=0a5f4135fe';
import { CATS, DOMESTIC, OVERSEAS, SYMBOL, catOf } from './card.js?v=0a5f4135fe';
import { product } from './product.js?v=0a5f4135fe';
import { homeSync } from './homesync.js?v=0a5f4135fe';

const SUPPLY = ['자체 개발', '랜드사', '에이전시'], KINDS = ['라운드', '외부라운드', '관광', '이동', '휴식'], MEALS = ['조식', '중식', '석식'], CUR = ['KRW', 'USD', 'JPY', 'EUR', 'CNY', 'THB', 'VND', 'MYR', 'PHP', 'IDR', 'TWD'];
const UNITS = [['인박', '1인 1박'], ['방박', '방 1개 1박 (2인 1실)'], ['라운드', '1인 1라운드'], ['인식', '1인 1끼'], ['인회', '1인 한 번'], ['팀', '팀 전체 한 번']], INCLUDE = [['포함', '포함'], ['선택', '선택 (고르면 더함)'], ['현지 지불', '현지 지불'], ['불포함', '불포함']];
const QUICK = [['일비 (그린피, 숙박)', '인박'], ['그린피', '라운드'], ['숙박', '방박'], ['항공료', '인회'], ['석식', '인식', 2]];
export const EXTRA = ['샌딩/픽업', '숙박', '관광', '외부라운딩', '기타'], EUNIT = [['1인', '1인'], ['1인 1박', '1인 1박'], ['팀', '팀 전체'], ['차량', '차량 1대']];
const uuid = () => crypto.randomUUID(), clean = s => String(s ?? '').replace(/[,\s]/g, ''), numOk = s => /^\d+(\.\d{1,4})?$/.test(clean(s)), show = n => n == null ? '' : Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 4 });
export const money = (n, c) => c === 'KRW' ? show(n) + '원' : `${show(n)} ${c}`;
export const extraQty = (unit, b) => unit === '1인' ? b.people : unit === '1인 1박' ? b.people * Math.max(1, b.nights ?? 1) : 1;

export function goods({ D, S, esc, won, day, opt, toast, refresh, failText, list }) {
  let E = null, G = null, X = null, off = false, busy = false, seq = 0, timer, pick = false, del = null;   // E: 열어 둔 상품 { uid, tab }, G: 고치는 중인 원가, X: 고치는 중인 추가 요금표, pick: 새 상품의 권역 고르기, del: 삭제를 확인하는 중인 상품
  const W = product({ S, esc, opt, toast, failText, entered: () => [...new Set(D().products.map(p => p.place).filter(Boolean))], onStatus: n => HS.draw(n) });
  const HS = homeSync({ D, esc, toast, refresh, failText, list, editor: () => ({ now: E?.tab === 'web' ? W.now : null, flush: W.flush, reload: () => W.start(E.uid), open: openE }) });
  const $ = s => document.querySelector(s), plus = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10), booked = id => D().bookings.filter(b => b.product_uid === id && b.booking_status !== '예약취소').length;
  const priced = i => !i.bundled && ['포함', '선택'].includes(i.include), rateOf = c => c === 'KRW' ? 1 : D().fx.find(x => x.currency === c)?.rate;
  const go = id => { const t = document.getElementById(id); t?.focus(); return t; };

  // 저장된 상품에서 아직 정하지 않은 것
  function lacks(p) {
    const r = []; if (!p.items.some(i => priced(i) && i.include === '포함')) return ['원가 입력 전'];
    for (const i of p.items) if (i.include === '포함' && priced(i)) { if (!i.rates.length || i.rates.some(x => x.amount == null)) r.push(i.name + ' 금액'); else if (i.rates.some(x => !rateOf(x.currency))) r.push(i.name + ' 환율'); }
    if (p.fee_tgt == null) r.push('더골프트렌드 수수료'); if (p.fee_agency == null) r.push('에이전시 수수료'); return r;
  }
  const price = p => p.inquiry ? '별도 문의' : p.price_mode === 'auto' ? '<span class="mute">요금 항목에서 자동</span>' : p.card_price ? `${show(p.card_price)}${SYMBOL[p.card_currency] || p.card_currency}` : '<span class="warn">입력 전</span>';
  const web = p => '<span>' + (p.published ? p.has_draft ? '<span class="tag s1">고친 내용 있음</span>' : '<span class="tag s2">반영됨</span>' : p.has_draft ? '<span class="tag s0">초안</span>' : '<span class="tag">입력 전</span>') + (p.visibility === 'hide' ? ' <span class="tag ex">숨김</span>' : '') + HS.tag(p.id) + '</span>';
  const name = p => p.draft_title?.trim() || p.title, catChips = a => a.map(c => `<button data-gcat="${c[0]}">${c[1]}</button>`).join('');

  function home() {
    const q = S.q.trim().toLowerCase(), all = D().products, hidden = all.filter(p => !p.active).length, rows = all.filter(p => (off || p.active) && (!S.supply || p.supply === S.supply) && (!S.cat || p.category_id === S.cat) && (!q || [name(p), p.place].join(' ').toLowerCase().includes(q))), sortable = !S.supply && !q, base = D().settings, x = X ?? D().prices.map(e => ({ ...e, place: e.place || '', amount: show(e.amount) }));
    const places = [...new Set(all.map(p => p.place).filter(Boolean))], sel = (k, i, o, v, t) => `<select id="x-${i}-${k}" data-x="${i}.${k}" aria-label="${i + 1}번째 ${t}">${o.map(([a, n]) => opt(a, n, v)).join('')}</select>`, count = c => all.filter(p => p.category_id === c).length;
    const row = p => { const l = lacks(p), n = booked(p.id); return `<tr data-row="${esc(p.id)}" data-cat="${p.category_id || ''}"><td class="dh">${sortable && p.category_id ? `<button class="dg" data-gdrag="${esc(p.id)}" aria-label="${esc(name(p))} 순서. 끌거나 위아래 화살표 키로 옮깁니다">≡</button>` : ''}</td><td data-l="상품"><button class="lk" data-gp="${esc(p.id)}">${esc(name(p))}</button></td><td data-l="홈페이지">${web(p)}</td><td data-l="기간">${esc(p.period || '-')}</td><td data-l="카드 가격">${price(p)}</td><td data-l="구분">${esc(p.supply || '-')}</td><td data-l="원가">${!p.active ? '<span class="mute">판매 중지</span>' : l.length ? `<span class="warn" title="${esc(l.join(', '))}">${esc(l[0])}${l[0] === '원가 입력 전' ? '' : ' 필요'}${l.length > 1 ? ` 외 ${l.length - 1}` : ''}</span>` : '입력 완료'}</td><td class="n" data-l="예약">${n}팀</td>
      <td class="ra">${del === p.id ? `<span class="warn">삭제할까요?</span> <button data-gdel2="${esc(p.id)}">삭제</button><button data-gdelx>취소</button>` : `<button data-gcp="${esc(p.id)}">복제</button><button data-gdel="${esc(p.id)}">삭제</button>`}</td></tr>`; };
    $('#list').innerHTML = `${HS.bar()}<div class="gh"><div class="pick" style="margin:0"><label>권역<select id="gcat">${opt('', `전체 (${all.length})`, S.cat || '')}${[['국내', DOMESTIC], ['해외', OVERSEAS]].map(([t, a]) => `<optgroup label="${t}">${a.map(c => opt(c[0], `${c[1]} (${count(c[0])})`, S.cat)).join('')}</optgroup>`).join('')}</select></label><div class="seg" role="group" aria-label="구분으로 거르기">${['', ...SUPPLY].map(k => `<button data-gs="${k}" aria-pressed="${(S.supply || '') === k}">${k || '전체'}</button>`).join('')}</div></div><div class="hb"><button class="go" data-gnew>새 상품</button></div></div>
    ${pick ? `<div class="note" id="gpick"><p><b>어느 권역의 상품인가요?</b></p><p class="mute">국내</p><div class="quick">${catChips(DOMESTIC)}</div><p class="mute" style="margin-top:8px">해외</p><div class="quick">${catChips(OVERSEAS)}</div><button data-gpx>취소</button></div>` : ''}
    ${rows.length ? `<table class="gl"><thead><tr><th></th><th>상품</th><th>홈페이지</th><th>기간</th><th>카드 가격</th><th>구분</th><th>원가</th><th class="n">예약</th><th></th></tr></thead><tbody>${[...CATS, [null, '권역 정하기 전']].map(c => { const g = rows.filter(p => (p.category_id || null) === c[0]); return g.length ? `<tr class="gc"><td colspan="9"><b>${c[1]}</b> ${g.length}개</td></tr>${g.map(row).join('')}` : ''; }).join('')}</tbody></table>` : `<div class="note"><p>${q || S.supply || S.cat ? '조건에 맞는 상품이 없습니다.' : '아직 상품이 없습니다. 새 상품을 눌러 등록하세요.'}</p></div>`}
    ${hidden ? `<label class="ck"><input type="checkbox" id="goff" ${off ? 'checked' : ''}>판매 중지한 상품 ${hidden}개도 보기</label>` : ''}
    <form id="gx" novalidate class="card"><h2>추가 요금표</h2><p class="mute">예약한 뒤에 붙는 요금입니다. 여기 적어 두면 행사표에서 골라 예약에 붙입니다. 지역을 비우면 모든 상품에서 씁니다. 금액을 바꿔도 이미 붙인 예약은 그대로입니다.</p><datalist id="gpl">${places.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
      <div class="xh" aria-hidden="true"><span>구분</span><span>이름</span><span>지역</span><span>계산 단위</span><span>통화</span><span>금액</span><span></span></div>
      ${x.map((e, i) => `<div class="xr">${sel('kind', i, EXTRA.map(k => [k, k]), e.kind, '구분')}<input id="x-${i}-name" data-x="${i}.name" maxlength="60" aria-label="${i + 1}번째 이름" placeholder="이름" value="${esc(e.name)}"><input id="x-${i}-place" data-x="${i}.place" list="gpl" maxlength="60" aria-label="${i + 1}번째 지역" placeholder="모든 지역" value="${esc(e.place)}">${sel('unit', i, EUNIT, e.unit, '계산 단위')}${sel('currency', i, CUR.map(c => [c, c]), e.currency, '통화')}<input id="x-${i}-amount" data-x="${i}.amount" class="n" inputmode="decimal" aria-label="${i + 1}번째 금액" placeholder="금액" value="${esc(e.amount)}"><button type="button" data-xdel="${i}" aria-label="${esc(e.name || i + 1 + '번째 줄')} 빼기">빼기</button></div>`).join('') || '<p class="mute">아직 추가 요금이 없습니다.</p>'}
      <div class="acts"><button type="button" data-xadd>추가 요금 더하기</button><button class="go" ${X ? '' : 'disabled'}>추가 요금표 저장</button></div></form>
    <div class="two"><form id="gf" novalidate class="card"><h2>환율</h2><p class="mute">외국 돈 1단위가 몇 원인지 적습니다. 오늘부터 새로 계산하는 금액에만 쓰고, 이미 계산한 예약은 그대로입니다.</p>
      <div class="g2">${D().fx.map(f => `<label>1 ${esc(f.currency)}<input id="fx-${esc(f.currency)}" name="${esc(f.currency)}" inputmode="decimal" value="${show(f.rate)}"><small>${day(f.from)}부터 적용</small></label>`).join('')}<label>새 통화<select id="fxn" name="cur">${opt('', '고르기', '')}${CUR.filter(c => c !== 'KRW' && !D().fx.some(f => f.currency === c)).map(c => opt(c, c, '')).join('')}</select></label><label>새 통화 1단위 (원)<input id="fxv" name="rate" inputmode="decimal"></label></div><div class="acts"><button class="go">환율 저장</button></div></form>
    <form id="gb" novalidate class="card"><h2>예약금과 잔금 기한</h2><p class="mute">새로 받는 예약부터 적용합니다.</p><div class="g2"><label>국내 예약금 (1인, 원)<input id="b1" name="deposit_domestic" inputmode="numeric" value="${show(base.deposit_domestic)}"></label><label>해외 예약금 (1인, 원)<input id="b2" name="deposit_overseas" inputmode="numeric" value="${show(base.deposit_overseas)}"></label><label>잔금 기한 (출발 며칠 전)<input id="b3" name="balance_due_days" inputmode="numeric" value="${base.balance_due_days}"></label></div><div class="acts"><button class="go">기준 저장</button></div></form></div>`;
  }

  // 저장된 상품을 화면에서 고치기 좋은 모양으로 편다. 일정은 박수에 맞춰 날마다 한 줄로 편다.
  const blankRate = () => ({ amount: '', currency: 'KRW', from: '', to: '', w: Array(7).fill(false), tee: '', pmin: '', pmax: '' });
  const dayAt = (a, i, n) => a[i === 0 ? 0 : i === n ? a.length - 1 : Math.min(i, Math.max(a.length - 2, 0))] || { k: '라운드', m: [0, 0, 0] };
  const spread = (a, n) => Array.from({ length: n + 1 }, (_, i) => { const x = dayAt(a, i, n); return { k: x.k, m: MEALS.map((_, j) => !!x.m?.[j]) }; });
  function draftOf(p) {
    const s = v => v == null ? '' : String(v), first = !p.cost_rev && !p.items.length, web = W.now?.d, n = first ? (/(\d+)\s*일/.exec(web?.period || '')?.[1] - 1 || parseInt(web?.stay_nights?.[0]) || p.nights) : p.nights;   // 처음이면 카드에 적은 기간으로 박수를 채운다
    return { uid: p.id, seen: p.cost_rev, active: p.active, supply: p.supply || '', nights: String(n), days: spread(p.days.length ? p.days : [{ k: '라운드', m: [0, 0, 0] }, { k: '라운드', m: [1, 0, 0] }, { k: '라운드', m: [1, 0, 0] }], n), fee_tgt_kind: p.fee_tgt_kind, fee_tgt: show(p.fee_tgt), fee_agency_kind: p.fee_agency_kind, fee_agency: first && p.fee_agency == null ? '0' : show(p.fee_agency),
      items: p.items.map(i => ({ id: i.id, name: i.name, unit: i.unit, include: i.include, meal: s(i.meal ?? 0), bundled: i.bundled, rates: i.rates.map(r => ({ amount: show(r.amount), currency: r.currency, from: s(r.from), to: s(r.to), w: Array.from({ length: 7 }, (_, j) => !!r.weekdays?.includes(j)), tee: s(r.tee), pmin: s(r.pmin), pmax: s(r.pmax) })) })) };
  }
  async function openE(uid, cat) {
    if (busy) return; busy = true; try { await W.start(uid, cat); } catch (e) { toast(failText(e)); return; } finally { busy = false; }
    E = { uid: W.now.uid, tab: 'web' }; G = null; pick = false; del = null; list(); scrollTo(0, 0); $('#gtitle').focus();
  }
  // 원가를 처음 열 때는 상품이 먼저 저장되어 있어야 한다.
  async function tab(t) {
    if (busy || t === E.tab) return;
    if (t === 'cost' && !G) {
      if (W.now.rev == null && !W.now.dirty) { toast('제목이나 지역명을 먼저 적어 주세요.'); return; }
      busy = true; const ok = await W.flush(); if (ok && !D().products.some(p => p.id === E.uid)) await refresh(); busy = false;
      const p = D().products.find(x => x.id === E.uid); if (!ok || !p) { toast('초안을 저장하지 못해 원가를 열 수 없습니다. 연결을 확인한 뒤 다시 눌러 주세요.'); return; }
      G = { d: draftOf(p), dirty: false, day: plus(D().today, 30), people: '4', opts: [], tee: '', pv: null, state: 'idle', msg: '' };
    }
    E.tab = t; list(); $(`[data-gt="${t}"]`).focus(); if (t === 'cost') recalc(true); else W.pics();
  }
  async function shut() {
    if (busy) return; busy = true; const ok = await W.flush(); busy = false; if (!ok) { toast('아직 저장하지 못한 내용이 있어 닫지 않았습니다. 연결을 확인한 뒤 다시 눌러 주세요.'); return; }
    const old = G, e = E; W.close(); E = G = null; seq++; await refresh(); $(`[data-gp="${e.uid}"]`)?.focus();
    if (old?.dirty) toast('원가는 저장하지 않고 닫았습니다.', async () => { await openE(e.uid); if (!E) return; G = old; E.tab = 'cost'; list(); recalc(true); });
  }

  // 보내기 전에 빠진 것과 틀린 것을 찾는다: [설명, 고칠 칸]
  function wrong(d, saving) {
    if (saving && !d.supply) return ['구분을 고르세요.', 'g-supply'];
    if (!/^\d{1,2}$/.test(d.nights) || +d.nights > 60) return ['박수를 0부터 60까지로 적어 주세요.', 'g-nights'];
    for (const [k, t] of [['fee_tgt', '더골프트렌드 수수료'], ['fee_agency', '에이전시 수수료']]) if (d[k].trim() && !numOk(d[k])) return [`${t}를 숫자로 적어 주세요.`, 'g-' + k];
    const seen = new Set();
    for (const [i, x] of d.items.entries()) {
      const n = x.name.trim(); if (!n) return ['요금 항목의 이름을 적어 주세요.', `g-items-${i}-name`]; if (seen.has(n)) return [`${n} 항목이 두 번 있습니다. 이름을 다르게 적어 주세요.`, `g-items-${i}-name`]; seen.add(n);
      if (priced(x)) for (const [j, r] of x.rates.entries()) {
        const id = k => `g-items-${i}-rates-${j}-${k}`;
        if (r.amount.trim() && !numOk(r.amount)) return [`${n}: 금액을 숫자로 적어 주세요.`, id('amount')]; if (r.from && r.to && r.to < r.from) return [`${n}: 끝나는 날이 시작하는 날보다 빠릅니다.`, id('to')];
        for (const k of ['pmin', 'pmax']) if (r[k].trim() && !/^[1-9]\d{0,2}$/.test(r[k].trim())) return [`${n}: 인원을 숫자로 적어 주세요.`, id(k)]; if (r.pmin.trim() && r.pmax.trim() && +r.pmax < +r.pmin) return [`${n}: 인원 범위가 거꾸로 되어 있습니다.`, id('pmax')];
      }
    }
  }
  const pack = d => { const n = s => clean(s) === '' ? null : Number(clean(s)); return { uid: d.uid, seen: d.seen, active: d.active, supply: d.supply || null, nights: +d.nights, days: d.days.map(x => ({ k: x.k, m: x.m.map(Number) })), fee_tgt_kind: d.fee_tgt_kind, fee_tgt: n(d.fee_tgt), fee_agency_kind: d.fee_agency_kind, fee_agency: n(d.fee_agency),
    items: d.items.map(i => ({ id: i.id, name: i.name.trim(), unit: i.unit, include: i.include, meal: i.unit === '인식' ? +i.meal : null, bundled: i.bundled, rates: !priced(i) ? [] : i.rates.map(r => ({ amount: n(r.amount), currency: r.currency, from: r.from || null, to: r.to || null, weekdays: r.w.every(Boolean) || !r.w.some(Boolean) ? null : r.w.flatMap((v, j) => v ? [j] : []), tee: n(r.tee), pmin: n(r.pmin), pmax: n(r.pmax) })) })) }; };

  function recalc(now) {
    clearTimeout(timer); const n = ++seq, g = G; if (!g || E?.tab !== 'cost') return;
    const bad = wrong(g.d), ppl = /^[1-9]\d{0,2}$/.test(String(g.people).trim()); if (bad || !ppl) { g.state = 'bad'; g.msg = bad ? bad[0] : '인원을 1명 이상으로 적어 주세요.'; result(); return; }
    g.state = 'wait'; result();
    timer = setTimeout(async () => {
      try { const r = await db.previewProduct(pack(g.d), { day: g.day, people: +g.people, options: g.opts.filter(o => g.d.items.some(i => i.include === '선택' && i.name.trim() === o)), tee: g.tee }); if (n !== seq) return; g.pv = r; g.state = 'ok'; } catch (e) { if (n !== seq) return; g.state = 'fail'; g.msg = failText(e); }
      if (G === g) result();
    }, now ? 0 : 600);
  }
  const man = n => `${(n / 1e4).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`;
  function result() {
    const el = $('#gres'); if (!el) return; const g = G, held = el.contains(document.activeElement) && document.activeElement.dataset, q = g.pv?.quote, days = g.pv?.days || [], [y, m] = g.day.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), none = days.filter(x => x.per == null).length;
    let h = `<div class="mv"><button type="button" data-gm="-1" aria-label="지난달">‹</button><b>${y}년 ${m}월</b><button type="button" data-gm="1" aria-label="다음 달">›</button></div>`;
    if (['bad', 'fail'].includes(g.state)) h += `<p class="warn">${g.state === 'fail' ? '계산하지 못했습니다. ' : ''}${esc(g.msg)}</p>`;
    else if (!q || days[0]?.d.slice(0, 7) !== g.day.slice(0, 7)) h += '<p class="mute">계산 중입니다.</p>';
    else {
      h += `<div class="cal ${g.state === 'wait' ? 'old' : ''}">${[...'일월화수목금토'].map(x => `<span>${x}</span>`).join('')}${'<i></i>'.repeat(first)}${days.map(x => `<button type="button" data-gd="${x.d}" aria-pressed="${x.d === g.day}" aria-label="${day(x.d)} 출발 ${x.per == null ? '요금 미정' : '1인 ' + won(x.per)}">${+x.d.slice(8)}<small class="${x.per == null ? 'warn' : ''}">${x.per == null ? '미정' : man(x.per)}</small></button>`).join('')}</div>
      <p class="mute">출발일별 1인당 판매가를 만원 단위로 줄여 보여 줍니다.${none ? ` <span class="warn">${days.length}일 중 ${none}일은 요금을 계산할 수 없습니다.</span>` : ''}</p>
      <div class="due"><span>${day(g.day)} 출발, ${esc(g.people)}명</span>${q.total == null ? `<strong class="warn">미정</strong><ul>${q.missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<strong>${won(q.total)}</strong><span>1인당 ${won(Math.round(q.total / g.people))}</span><dl>${q.lines.map(l => `<dt>${esc(l.name)}</dt><dd>${won(l.amount)}</dd>`).join('')}<dt class="t">원가</dt><dd class="t">${won(q.cost)}</dd><dt>더골프트렌드 수수료</dt><dd>${won(q.fee_tgt)}</dd><dt>에이전시 수수료</dt><dd>${won(q.fee_agency)}</dd></dl>`}</div>
      ${q.missing.some(x => x.endsWith('겹침')) ? '<p class="warn">같은 날에 맞는 단가 줄이 둘 이상입니다. 기간이나 요일을 나눠 주세요.</p>' : ''}`;
    }
    el.innerHTML = h; if (held) el.querySelector(held.gd ? `[data-gd="${held.gd}"]` : held.gm ? `[data-gm="${held.gm}"]` : 'none')?.focus();
  }

  function edit() {
    $('#list').innerHTML = `<div class="gh"><strong id="gtitle" tabindex="-1">${esc(W.now.d.title.trim() || '새 상품')}</strong><div class="hb"><button data-gclose>상품 목록으로</button><button data-gcopy>복제</button></div></div>
    <div class="seg" id="gtabs" role="group" aria-label="입력 종류"><button data-gt="web" aria-pressed="${E.tab === 'web'}">홈페이지에 보일 내용</button><button data-gt="cost" aria-pressed="${E.tab === 'cost'}">원가·수수료 (비공개)</button></div><div id="gbody"></div>`;
    if (E.tab === 'cost') cost(); else W.form();
  }

  function cost() {
    const { d } = G, id = p => 'g-' + p.replaceAll('.', '-'), inp = (p, v, a = '') => `<input id="${id(p)}" data-g="${p}" value="${esc(v)}" ${a}>`, sel = (p, o, v, a = '') => `<select id="${id(p)}" data-g="${p}" ${a}>${o.map(([x, t]) => opt(x, t, v)).join('')}</select>`, ck = (p, v, t, a = '') => `<input type="checkbox" id="${id(p)}" data-g="${p}" ${v ? 'checked' : ''} ${a}>${t}`;
    const n = booked(d.uid), w = W.now.d, tees = [...new Set(d.items.filter(priced).flatMap(i => i.rates.map(r => r.tee)).filter(Boolean))].sort((a, b) => a - b), optional = d.items.filter(i => i.include === '선택' && i.name.trim()), hours = [['', '전체'], ...Array.from({ length: 17 }, (_, i) => [i + 4, `${i + 4}시대`])];
    if (G.tee && !tees.includes(G.tee)) G.tee = '';
    const rate = (r, i, j) => { const p = `items.${i}.rates.${j}`; return `<div class="rt"><label class="amt">금액<span>${sel(p + '.currency', CUR.map(c => [c, c]), r.currency, 'aria-label="통화"')}${inp(p + '.amount', r.amount, 'class="n" inputmode="decimal" placeholder="비우면 미정"')}</span></label>
      <label>시작하는 날${inp(p + '.from', r.from, 'type="date"')}</label><label>끝나는 날${inp(p + '.to', r.to, 'type="date"')}</label><fieldset><legend>요일 (비우면 매일)</legend><div class="wk">${[...'일월화수목금토'].map((t, w) => `<label>${ck(`${p}.w.${w}`, r.w[w], `<span>${t}</span>`)}</label>`).join('')}</div></fieldset>
      <label class="s">인원부터${inp(p + '.pmin', r.pmin, 'inputmode="numeric" maxlength="3" placeholder="전체"')}</label><label class="s">인원까지${inp(p + '.pmax', r.pmax, 'inputmode="numeric" maxlength="3" placeholder="전체"')}</label><label class="s2">티타임${sel(p + '.tee', hours, r.tee)}</label><div class="rb"><button type="button" data-grc="${i}.${j}">복사</button><button type="button" data-grx="${i}.${j}" aria-label="이 단가 빼기">빼기</button></div></div>`; };
    $('#gbody').innerHTML = `<p class="mute" style="margin:12px 0">여기 적은 내용은 홈페이지로 보내지 않습니다. 새 예약의 금액을 계산하는 데 씁니다.${n ? ` 이 상품으로 받은 예약이 ${n}팀 있습니다. 일정과 식사를 바꾸면 그 팀들의 인원표도 바뀝니다. 이미 계산한 예약 금액은 바뀌지 않습니다.` : ''}</p>
    <div class="ed"><form id="gp" novalidate>
      <section class="card"><h2>운영 정보</h2><div class="g4"><label class="w2">구분${sel('supply', [...(d.supply ? [] : [['', '고르세요']]), ...SUPPLY.map(x => [x, x])], d.supply)}</label><label>박수 (떠나서 돌아올 때까지)${inp('nights', d.nights, 'type="number" min="0" max="60" inputmode="numeric"')}</label><label class="ck" style="align-self:end">${ck('active', d.active, '판매 중')}</label></div></section>
      <section class="card"><h2>일정과 포함 식사</h2><p class="mute">여기 표시한 라운드와 식사를 일정 화면의 인원표가 셉니다.</p>${d.days.map((x, i) => `<div class="dy"><b>${i + 1}일차</b>${sel(`days.${i}.k`, KINDS.map(k => [k, k === '외부라운드' ? '외부라운딩' : k]), x.k, `aria-label="${i + 1}일차 일정"`)}<div>${MEALS.map((t, j) => `<label class="ck">${ck(`days.${i}.m.${j}`, x.m[j], t)}</label>`).join('')}</div></div>`).join('')}</section>
      <section class="card"><h2>원가 항목</h2><p class="mute">단가 줄이 여러 개면 날짜와 인원에 맞는 줄을 쓰고, 여러 줄이 맞으면 조건이 더 많은 줄을 씁니다. 예: 조건 없는 평소 요금 한 줄, 금·토만 고른 주말 요금 한 줄.</p>
      ${d.items.map((x, i) => `<div class="it"><div class="ih"><label>항목 이름${inp(`items.${i}.name`, x.name, 'maxlength="60"')}</label><label>계산 단위${sel(`items.${i}.unit`, UNITS, x.unit)}</label>${x.unit === '인식' ? `<label>식사${sel(`items.${i}.meal`, MEALS.map((t, j) => [j, t]), x.meal)}</label>` : ''}<label>포함 여부${sel(`items.${i}.include`, INCLUDE, x.include)}</label><button type="button" data-gix="${i}" aria-label="${esc(x.name || '이 항목')} 항목 빼기">항목 빼기</button></div>
        ${['포함', '선택'].includes(x.include) ? `<label class="ck">${ck(`items.${i}.bundled`, x.bundled, '다른 요금에 들어 있어서 따로 더하지 않음')}</label>` : ''}${priced(x) ? `${x.rates.map((r, j) => rate(r, i, j)).join('')}<button type="button" data-gra="${i}">단가 더하기</button>` : ''}</div>`).join('')}
      <div class="acts">${QUICK.map((k, i) => d.items.some(x => x.name === k[0]) ? '' : `<button type="button" data-gia="${i}">+ ${k[0]}</button>`).join('')}<button type="button" data-gia="-1">+ 직접 적기</button></div></section>
      <section class="card"><h2>수수료</h2><p class="mute">판매가는 원가에 두 수수료를 더한 금액입니다. 비우면 미정이라 예약을 받을 수 없고, 없으면 0을 적습니다.</p><div class="g4">${[['tgt', '더골프트렌드'], ['agency', '에이전시']].map(([k, t]) => `<label>${t} 방식${sel(`fee_${k}_kind`, [['won', '1인당 금액'], ['percent', '원가의 %']], d[`fee_${k}_kind`])}</label><label>${t} 수수료 (${d[`fee_${k}_kind`] === 'percent' ? '%' : '원'})${inp(`fee_${k}`, d[`fee_${k}`], 'class="n" inputmode="decimal" placeholder="미정"')}</label>`).join('')}</div></section>
      <div class="sv"><button class="go" id="gsave" ${busy ? 'disabled' : ''}>원가 저장</button></div></form>
    <aside class="pv card" aria-label="미리 계산"><h2>미리 계산</h2><p class="mute">저장하기 전에도 지금 적은 내용으로 계산합니다.${w.price_mode === 'manual' && w.card_price && !w.price_inquiry ? ` 홈페이지 카드 가격은 ${show(w.card_price)}${SYMBOL[w.card_currency] || w.card_currency}입니다.` : ''}</p><div class="g2"><label>인원<input id="gpp" type="number" min="1" max="999" inputmode="numeric" value="${esc(G.people)}"></label>${tees.length ? `<label>티타임<select id="gpt">${opt('', '정하지 않음', G.tee)}${tees.map(t => opt(t, t + '시대', G.tee)).join('')}</select></label>` : ''}</div>${optional.map((i, k) => `<label class="ck"><input type="checkbox" id="gpo${k}" data-go="${esc(i.name.trim())}" ${G.opts.includes(i.name.trim()) ? 'checked' : ''}>${esc(i.name)}</label>`).join('')}<div id="gres" aria-live="polite"></div></aside></div>`;
    result();
  }
  const view = () => { $('#q').hidden = !!E; if (E) edit(); else home(); };
  const redraw = (id, now) => { cost(); const t = id && go(id); recalc(now); return t; };
  const touch = () => { G.dirty = true; };
  async function act(fn, ok) { if (busy) return; busy = true; let err; try { await fn(); } catch (e) { err = e; } busy = false; await refresh(); if (err) toast(failText(err)); else ok(); }
  async function copy(uid) {
    if (busy) return; if (G?.dirty) { toast('원가를 먼저 저장한 뒤 복제하세요.'); return; } const to = 'p-' + uuid().slice(0, 13);
    if (E && !await W.flush()) { toast('초안을 저장한 뒤 복제하세요.'); return; } if (E && W.now.rev == null) { toast('아직 저장한 내용이 없습니다.'); return; }
    await act(() => db.copyProduct(uid, to), () => {}); if (D().products.some(p => p.id === to)) { W.close(); E = G = null; await openE(to); toast('원가까지 복제했습니다. 제목을 바꿔 주세요.'); }
  }

  /* 순서 바꾸기: 손잡이를 끌거나 화살표 키로 옮긴다. 같은 권역 안에서만 움직인다. */
  const mates = r => [...document.querySelectorAll(`tr[data-cat="${r.dataset.cat}"]`)];
  async function order(r) { const ids = mates(r).map(x => x.dataset.row); ids.forEach((id, i) => { D().products.find(p => p.id === id).sort_order = i + 1; }); D().products.sort((a, b) => a.sort_order - b.sort_order); try { await db.orderProducts(ids); toast('순서를 저장했습니다.'); } catch (e) { toast('순서를 저장하지 못했습니다. ' + failText(e)); refresh(); } }
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-gdrag]'); if (!h) return; e.preventDefault(); const r = h.closest('tr'), was = mates(r).indexOf(r); h.setPointerCapture(e.pointerId); r.classList.add('dn');
    // 끄는 줄을 직접 옮기면 브라우저가 끌기를 끊으므로, 끄는 줄은 두고 지나친 줄들을 반대쪽으로 옮긴다.
    const move = m => {
      const x = mates(r).find(t => { const b = t.getBoundingClientRect(); return m.clientY > b.top && m.clientY < b.bottom; }); if (!x || x === r) return;
      const b = x.getBoundingClientRect(), below = r.compareDocumentPosition(x) & 4; if (below ? m.clientY < b.top + b.height / 3 : m.clientY > b.bottom - b.height / 3) return;
      let n; do { n = below ? r.nextElementSibling : r.previousElementSibling; r[below ? 'before' : 'after'](n); } while (n !== x);
    };
    const end = () => { h.removeEventListener('pointermove', move); r.classList.remove('dn'); if (mates(r).indexOf(r) !== was) order(r); }; h.addEventListener('pointermove', move); h.addEventListener('lostpointercapture', end, { once: true });
  });
  document.addEventListener('keydown', e => { const h = e.target.closest?.('[data-gdrag]'); if (!h || !['ArrowUp', 'ArrowDown'].includes(e.key)) return; e.preventDefault(); const r = h.closest('tr'), a = mates(r), x = a[a.indexOf(r) + (e.key === 'ArrowUp' ? -1 : 1)]; if (!x) return; x[e.key === 'ArrowUp' ? 'before' : 'after'](r); h.focus(); order(r); });

  async function send(fn, msg, then) {
    if (busy) return; busy = true; document.querySelectorAll('#gp .go, #gx .go, #gf .go, #gb .go').forEach(b => { b.disabled = true; });
    let err; try { await fn(); } catch (e) { err = e; } busy = false;
    if (!err) then?.(); const ok = await refresh(); if (!ok) list(); toast(err ? '저장을 확인하지 못했습니다. ' + failText(err) : msg); return !err;
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'), d = t?.dataset; if (!d || S.view !== 'goods') return;
    if ('gs' in d) { S.supply = d.gs; view(); $(`[data-gs="${d.gs}"]`).focus(); }
    else if ('gnew' in d) { if (S.cat) openE(null, S.cat); else { pick = true; view(); $('[data-gcat]').focus(); } }
    else if (d.gcat) openE(null, d.gcat);
    else if ('gpx' in d) { pick = false; view(); $('[data-gnew]').focus(); }
    else if (d.gp) openE(d.gp);
    else if (d.gt) tab(d.gt);
    else if (d.gcp || 'gcopy' in d) copy(d.gcp || E.uid);
    else if (d.gdel) { if (D().products.find(x => x.id === d.gdel)?.published) toast('홈페이지에 있는 상품은 홈페이지 관리자 페이지에서 지워 주세요. 지우면 여기에 표시되고, 원가와 예약은 남습니다.'); else if (booked(d.gdel)) toast('예약이 있는 상품은 삭제할 수 없습니다. 원가 화면에서 판매 중지로 바꿔 주세요.'); else { del = d.gdel; view(); $('[data-gdelx]').focus(); } }
    else if ('gdelx' in d) { const x = del; del = null; view(); $(`[data-gdel="${x}"]`)?.focus(); }
    else if (d.gdel2) { const p = D().products.find(x => x.id === d.gdel2); del = null; act(async () => { if (!(await db.removeProduct(p.id, true)).length) throw new Error('예약이 있거나 이미 바뀐 상품이라 삭제할 수 없습니다.'); }, () => toast(`${name(p)} 상품을 삭제했습니다.`, () => act(() => db.removeProduct(p.id, false), () => toast('되돌렸습니다.')))); }
    else if ('gclose' in d) shut();
    else if (d.gm) { const [y, m] = G.day.split('-').map(Number); G.day = new Date(Date.UTC(y, m - 1 + +d.gm, 1)).toISOString().slice(0, 10); recalc(true); }
    else if (d.gd) { G.day = d.gd; recalc(true); }
    else if (d.gia) { const q = QUICK[d.gia] || ['', '인회']; G.d.items.push({ id: null, name: q[0], unit: q[1], include: '포함', meal: String(q[2] ?? 0), bundled: false, rates: [blankRate()] }); touch(); const i = G.d.items.length - 1; redraw(`g-items-${i}-${q[0] ? 'rates-0-amount' : 'name'}`)?.scrollIntoView({ block: 'center' }); }
    else if (d.gix) { const x = G.d.items.splice(+d.gix, 1)[0], g = G, i = +d.gix; touch(); redraw(); toast(`${x.name || '항목'}을(를) 뺐습니다. 저장해야 남습니다.`, () => { if (G !== g) return; g.d.items.splice(i, 0, x); redraw(`g-items-${i}-name`); }); }
    else if (d.gra) { const r = G.d.items[+d.gra].rates; r.push({ ...blankRate(), currency: r.at(-1)?.currency || 'KRW' }); touch(); redraw(`g-items-${d.gra}-rates-${r.length - 1}-amount`); }
    else if (d.grc) { const [i, j] = d.grc.split('.').map(Number), r = G.d.items[i].rates; r.splice(j + 1, 0, structuredClone(r[j])); touch(); redraw(`g-items-${i}-rates-${j + 1}-amount`); }
    else if (d.grx) { const [i, j] = d.grx.split('.').map(Number); G.d.items[i].rates.splice(j, 1); touch(); redraw(); $(`[data-gra="${i}"]`)?.focus(); }
    else if ('xadd' in d) { xs().push({ id: uuid(), place: '', kind: EXTRA[0], name: '', unit: '1인', currency: 'KRW', amount: '' }); view(); go(`x-${X.length - 1}-kind`); }
    else if (d.xdel) { const i = +d.xdel, x = xs().splice(i, 1)[0]; view(); $('[data-xadd]').focus(); toast(`${x.name || '빈 줄'}을(를) 뺐습니다. 저장해야 남습니다.`, () => { if (!X) return; X.splice(i, 0, x); view(); }); }
  });
  const xs = () => X ??= D().prices.map(e => ({ ...e, place: e.place || '', amount: show(e.amount) }));

  document.addEventListener('input', e => {
    const t = e.target, d = t.dataset; if (S.view !== 'goods') return;
    if (t.id === 'goff') { off = t.checked; view(); go('goff'); return; } if (t.id === 'gcat') { S.cat = t.value; view(); go('gcat'); return; }
    if (d.x) { const [i, k] = d.x.split('.'); xs()[i][k] = t.value; $('#gx .go').disabled = busy; return; }
    if (!G || E.tab !== 'cost') return;
    if (t.id === 'gpp') { G.people = t.value; recalc(); return; } if (t.id === 'gpt') { G.tee = t.value; recalc(true); return; }
    if (d.go) { G.opts = t.checked ? [...G.opts, d.go] : G.opts.filter(x => x !== d.go); recalc(true); return; }
    if (!d.g) return; touch(); const ks = d.g.split('.'), last = ks.pop(), box = ks.reduce((o, k) => o[k], G.d); box[last] = t.type === 'checkbox' ? t.checked : t.value;
    if (d.g === 'nights') { if (/^\d{1,2}$/.test(t.value) && +t.value <= 60) { G.d.days = spread(G.d.days, +t.value); redraw(t.id); } else recalc(); return; }
    if (/\.(unit|include|bundled|tee)$/.test(d.g) || /_kind$/.test(d.g)) { redraw(t.id); return; }
    recalc();
  });
  document.addEventListener('change', e => { if (S.view === 'goods' && G && E.tab === 'cost' && /^items\.\d+\.name$/.test(e.target.dataset?.g || '') && G.d.items[e.target.dataset.g.split('.')[1]].include === '선택') { const to = document.activeElement?.id; setTimeout(() => { const id = document.activeElement?.id || to; if (G && E.tab === 'cost') { cost(); if (id) go(id); } }); } });
  document.addEventListener('focusout', e => { const t = e.target, k = t.dataset?.g || t.dataset?.x || ''; if (/(^|\.)(amount|fee_tgt|fee_agency)$/.test(k) && numOk(t.value)) t.value = show(clean(t.value)); });
  document.addEventListener('submit', e => {
    const f = e.target; if (!['gp', 'gx', 'gf', 'gb'].includes(f.id)) return; e.preventDefault(); if (busy) return;
    const stop = (m, id) => { toast(m); go(id)?.scrollIntoView({ block: 'center' }); };
    if (f.id === 'gp') {
      const bad = wrong(G.d, true); if (bad) return stop(...bad); const g = G;
      return send(() => db.saveProduct(pack(g.d)), '원가를 저장했습니다.', () => { g.saved = true; }).then(() => { if (g.saved && G === g) { const p = D().products.find(x => x.id === g.d.uid); g.saved = false; if (p) { g.d = draftOf(p); g.dirty = false; } cost(); go('gsave'); } if (G) recalc(true); });
    }
    if (f.id === 'gx') {
      const x = xs(); for (const [i, r] of x.entries()) { if (!r.name.trim()) return stop('추가 요금의 이름을 적어 주세요.', `x-${i}-name`); if (!numOk(r.amount)) return stop(`${r.name}: 금액을 숫자로 적어 주세요.`, `x-${i}-amount`); if (!rateOf(r.currency)) return stop(`${r.currency} 환율을 먼저 저장해 주세요.`, 'fxn'); }
      return send(() => db.savePrices(x.map((r, i) => ({ ...r, name: r.name.trim(), place: r.place.trim() || null, amount: Number(clean(r.amount)), sort: i + 1 })), D().prices.filter(p => !x.some(r => r.id === p.id)).map(p => p.id)), '추가 요금표를 저장했습니다.', () => { X = null; });
    }
    const v = Object.fromEntries(new FormData(f));
    if (f.id === 'gf') {
      const rows = D().fx.filter(x => clean(v[x.currency]) !== clean(show(x.rate))).map(x => [x.currency, v[x.currency], 'fx-' + x.currency]); if (v.cur || clean(v.rate)) { if (!v.cur) return stop('새 통화를 고르세요.', 'fxn'); rows.push([v.cur, v.rate, 'fxv']); }
      if (!rows.length) return toast('바뀐 환율이 없습니다.'); const bad = rows.find(r => !numOk(r[1]) || !Number(clean(r[1]))); if (bad) return stop(`${bad[0]} 환율을 숫자로 적어 주세요.`, bad[2]);
      return send(() => db.saveFx(rows.map(r => ({ currency: r[0], rate: Number(clean(r[1])) }))), '환율을 저장했습니다. 지금부터 새로 계산하는 금액에 씁니다.');
    }
    for (const [k, id] of [['deposit_domestic', 'b1'], ['deposit_overseas', 'b2'], ['balance_due_days', 'b3']]) if (!/^\d{1,8}$/.test(clean(v[k]))) return stop('숫자로 적어 주세요.', id);
    return send(() => db.saveBase(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(clean(x))]))), '예약금과 잔금 기한을 저장했습니다.');
  });
  return { view, keep: () => ({ E, W: W.keep(), G: G && { ...G, pv: null, state: 'idle' }, X }), restore: s => { W.restore(s?.W); E = W.now && s?.E || null; G = E && s.G || null; X = s?.X || null; }, start: () => { if (G) recalc(true); W.pics(); } };
}
